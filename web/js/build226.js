/*
 * Bingr web, build 226: BingrTV (eigen content van Bingr, mp4's op bingrtv.bingr.online). Pure logica (geen DOM), getest in
 * tools/test/build226_test.js. De schermen en de koppeling met speler, Live TV en Series staan in build226ui.js.
 *
 * - Lijst: Supabase-functie `bingrtv` {action:"list"} -> items {id, title, description, cover, video, videoHd, sort} + ttl (s);
 *   de links zijn ondertekend en 6 uur geldig, de lijst wordt bij start en bij een 403 vernieuwd.
 * - Build 228: lijst met {v:2} (items met live/inSeries/seriesId/season/episode + series); een antwoord zonder `series` (oude
 *   functie) werkt nog: dan is elk item een losse serie én zender. Zenders = items met live; series = BingrTV-series met
 *   seizoenen en afleveringen, plus losse items met inSeries (serie met één aflevering).
 * - Alleen met minstens één server, nooit in een kinderprofiel, uit te zetten (opslagsleutel `bingrtv.enabled`, standaard aan).
 * - Sessie-events {action:"event"} anoniem: geen account-id, e-mail of user agent; apparaat = korte aanduiding ("Chrome op Windows").
 * - Build 229: BingrTV heeft geen eigen Mijn lijst of lokale voortgang meer: Mijn lijst, voortgang en gezien staan in het gewone
 *   profiel van het account (myList `bingrtv|bingrtv:<uuid>`, progress `bingrtv:<video-uuid>` met playlistID "bingrtv", watched
 *   `bingrtv|bingrtv:<video-uuid>`) en synchroniseren mee (ook voor BingrTrack). Eenmalige migratie van `bingrtv.local.v1`.
 * - Watermerk tijdens het afspelen: rechtsboven, 15% van de breedte van het videovlak, dekking 0,58, niet klikbaar.
 */
(function (root) {
  'use strict';
  var B = root.B = root.B || {};
  var X = B.b226 = B.b226 || {};

  X.FUNCTION = 'bingrtv';
  /** Versie van het antwoord dat de app vraagt (build 228: items met live/inSeries/seriesId en een lijst series). */
  X.LIST_VERSION = 2;
  X.listBody = function () { return { action: 'list', v: X.LIST_VERSION }; };
  /** Sleutel van de groep in de categoriekeuze van Live TV en Series (naast @fav @recent @catchup). */
  X.KEY = '@bingrtv';
  X.NAME = 'BingrTV';
  X.STORE_KEY = 'bingrtv.enabled';
  X.HOST = 'bingrtv.bingr.online';
  X.ID_PREFIX = 'btv:';
  /** Standaard geldigheid van de links (seconden) als de server er geen noemt. */
  X.DEFAULT_TTL = 21600;
  /** Vernieuwen als er minder dan dit (ms) over is: de link moet nog de hele start van een video halen. */
  X.MARGIN = 15 * 60 * 1000;
  /** Verhouding van het logo (breedte / hoogte van de viewBox van bingrtv-logo.svg). */
  X.LOGO_RATIO = 9895 / 2169;
  X.WATERMARK = { widthFrac: 0.15, marginFrac: 0.03, opacity: 0.58 };
  X.EVERY = 60;

  // MARK: wanneer zichtbaar

  /** Schakelaar in de instellingen: standaard aan (alleen een bewaarde false zet het uit). */
  X.isEnabled = function (stored) { return stored !== false && stored !== 'false' && stored !== 0; };
  /** Alleen met minstens één server, nooit in een kinderprofiel en niet uitgezet. */
  /** (strict = kinderprofiel of leeftijdslimiet <= 12, zoals D.strict; `kids` blijft als oude naam geldig) */
  X.allowed = function (o) {
    o = o || {};
    return (o.servers | 0) > 0 && !o.kids && !o.strict && X.isEnabled(o.enabled);
  };

  // MARK: lijst van de server

  function isHttps(u) { return typeof u === 'string' && /^https:\/\/[^\s]+$/i.test(u); }
  function text(v, max) {
    if (v == null) return '';
    var s = String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    return max && s.length > max ? s.slice(0, max) : s;
  }
  /** Eén item van de server naar een veilig, vast model, of null (geen id, titel of https-video). */
  function intIn(v, lo, hi, def) { var n = Math.floor(Number(v)); return isFinite(n) && n >= lo && n <= hi ? n : def; }
  X.normalizeItem = function (it) {
    if (!it || typeof it !== 'object') return null;
    var id = text(it.id, 80), title = text(it.title, 200);
    if (!id || !title || !isHttps(it.video)) return null;
    var sort = Number(it.sort), sid = text(it.seriesId, 80);
    return {
      id: id, title: title, description: text(it.description, 2000),
      cover: isHttps(it.cover) ? it.cover : '', poster: isHttps(it.poster) ? it.poster : null, video: it.video, videoHd: isHttps(it.videoHd) ? it.videoHd : null,
      sort: isFinite(sort) ? sort : 100,
      // build 228: zonder deze velden (oud antwoord) is een item zender én serie
      live: it.live !== false, inSeries: it.inSeries !== false, seriesId: sid || null,
      season: intIn(it.season, 1, 99, 1), episode: intIn(it.episode, 1, 9999, 1)
    };
  };
  /** Eén serie van de server naar een veilig model, of null (geen id of titel). */
  X.normalizeSeries = function (s) {
    if (!s || typeof s !== 'object') return null;
    var id = text(s.id, 80), title = text(s.title, 200);
    if (!id || !title) return null;
    var sort = Number(s.sort);
    return { id: id, title: title, description: text(s.description, 2000), cover: isHttps(s.cover) ? s.cover : '',
      poster: isHttps(s.poster) ? s.poster : null, sort: isFinite(sort) ? sort : 100 };
  };
  /**
   * Antwoord van {action:"list"} naar {items, ttl, at, expires} of null (geen geldig antwoord). De volgorde van de server
   * blijft (sort oplopend); dubbele id's tellen één keer.
   */
  X.parseList = function (json, now) {
    if (!json || json.ok !== true || !Array.isArray(json.items)) return null;
    now = now == null ? Date.now() : now;
    var seen = Object.create(null), items = [];
    json.items.forEach(function (raw) {
      var it = X.normalizeItem(raw);
      if (it && !seen[it.id]) { seen[it.id] = 1; items.push(it); }
    });
    var ttl = Number(json.ttl);
    if (!(ttl > 0) || !isFinite(ttl)) ttl = X.DEFAULT_TTL;
    var v2 = Array.isArray(json.series), sseen = Object.create(null), series = [];
    if (v2) json.series.forEach(function (raw) {
      var s = X.normalizeSeries(raw);
      if (s && !sseen[s.id]) { sseen[s.id] = 1; series.push(s); }
    });
    return { items: items, series: series, v2: v2, ttl: ttl, at: now, expires: now + ttl * 1000 };
  };
  /** Moet de lijst opnieuw worden opgehaald? Nog niet gehaald, bijna verlopen, of geforceerd (start, 403). */
  X.needsRefresh = function (state, now, force) {
    if (force) return true;
    if (!state || !state.expires) return true;
    return (now == null ? Date.now() : now) >= state.expires - X.MARGIN;
  };

  // MARK: kwaliteit

  /**
   * 1080p-variant (videoHd) op zwakke apparaten en in de lichte modus (data besparen), als die er is. o: {saver, memory (GB),
   * cores}. Zwak = hooguit 2 GB geheugen of hooguit 2 processorkernen (waar de browser dat meldt).
   */
  X.useHd = function (o) {
    o = o || {};
    if (o.saver) return true;
    var mem = Number(o.memory), cores = Number(o.cores);
    return (mem > 0 && mem <= 2) || (cores > 0 && cores <= 2);
  };
  X.videoURL = function (item, hd) { return hd && item && item.videoHd ? item.videoHd : (item ? item.video : ''); };

  /** Is dit een (ondertekende) link van BingrTV? Dan speelt de speler hem direct af (https, nooit via de proxy). */
  /** Deellink van een BingrTV-serie (build 227): de deelpagina op bingr.online met het item-id. */
  X.SHARE_PAGE = 'https://bingr.online/titel/';
  X.shareURL = function (id) { return X.SHARE_PAGE + '?btv=' + encodeURIComponent(String(id || '')); };
  /** {title, text, url} voor navigator.share; textFn(titel) geeft de tekst (vertaald), of null zonder item. */
  X.shareData = function (item, textFn) {
    if (!item || !item.id || !item.title) return null;
    return { title: item.title, text: textFn ? textFn(item.title) : item.title, url: X.shareURL(item.id) };
  };
  X.isTVUrl = function (url) {
    var m = /^https:\/\/([^\/?#:@]+)(?::\d+)?\//i.exec(String(url || ''));
    return !!m && m[1].toLowerCase() === X.HOST;
  };

  // MARK: model: zenders en series uit de lijst (build 228)

  /**
   * Lijst naar {byId, channels, series}. channels = items met live (volgorde van de server). series = zichtbare series met
   * hun afleveringen (items met seriesId en inSeries, per seizoen op aflevering, dan sort) plus losse items met inSeries
   * (serie met één aflevering, id = video-uuid). Series zonder afleveringen vallen weg. Volgorde: sort, dan serverorde.
   * Oud antwoord (zonder `series`): elk item is een losse serie en een zender.
   */
  X.model = function (list) {
    var items = (list && list.items) || [], byId = Object.create(null), seriesBy = Object.create(null);
    items.forEach(function (it) { byId[it.id] = it; });
    var out = { byId: byId, channels: items.filter(function (it) { return it.live; }), series: [], seriesById: seriesBy };
    var entries = [];
    ((list && list.series) || []).forEach(function (s, i) {
      var eps = items.filter(function (it) { return it.inSeries && it.seriesId === s.id; });
      eps = eps.map(function (it, k) { return { it: it, k: k }; }).sort(function (a, b) {
        return (a.it.season - b.it.season) || (a.it.episode - b.it.episode) || (a.it.sort - b.it.sort) || (a.k - b.k);
      }).map(function (e) { return e.it; });
      if (!eps.length) return;
      var ms = { id: s.id, title: s.title, description: s.description, cover: s.cover, poster: s.poster, sort: s.sort, loose: false, episodes: eps };
      seriesBy[s.id] = ms; entries.push({ s: ms, sort: s.sort, i: i });
    });
    items.forEach(function (it, i) {
      if (!it.inSeries || it.seriesId) return;
      var ms = { id: it.id, title: it.title, description: it.description, cover: it.cover, poster: it.poster, sort: it.sort, loose: true, episodes: [it] };
      seriesBy[it.id] = ms; entries.push({ s: ms, sort: it.sort, i: 1e6 + i });
    });
    out.series = entries.sort(function (a, b) { return (a.sort - b.sort) || (a.i - b.i); }).map(function (e) { return e.s; });
    return out;
  };
  /** De serie van een video (afleveringsvideo of losse video met inSeries), anders null. */
  X.seriesOfItem = function (model, item) {
    if (!model || !item || !item.inSeries) return null;
    return model.seriesById[item.seriesId || item.id] || null;
  };
  /**
   * Deeplink/deellink: sleutel = serie-uuid of video-uuid. Een afleveringsvideo opent zijn serie; een video die niet in
   * Series staat (alleen Live TV) of een onbekende sleutel geeft null (stil naar Home).
   */
  X.resolve = function (model, key) {
    key = String(key == null ? '' : key);
    if (!model || !key) return null;
    if (model.seriesById[key]) return model.seriesById[key];
    return X.seriesOfItem(model, model.byId[key]);
  };
  /** "Seizoen 1 · Aflevering 2" (vertaald via L(sleutel, ...)). */
  X.episodeLabel = function (season, episode, L) { return L('Season %d \u00b7 Episode %d', season, episode); };
  /** "S1 E2" (voor Verder kijken en de kaart). */
  X.shortLabel = function (season, episode) { return 'S' + season + ' E' + episode; };
  /** Seizoenen van een serie: [{season, episodes:[item]}] oplopend. */
  X.seasons = function (ms) {
    var map = Object.create(null), out = [];
    ((ms && ms.episodes) || []).forEach(function (it) {
      if (!map[it.season]) { map[it.season] = { season: it.season, episodes: [] }; out.push(map[it.season]); }
      map[it.season].episodes.push(it);
    });
    return out.sort(function (a, b) { return a.season - b.season; });
  };
  /**
   * Welke aflevering "Afspelen" start: de laatst bekeken onafgemaakte; anders de eerste die nog niet gezien is (na de
   * laatst geziene); anders de eerste. st = lokale staat.
   */
  X.pickEpisode = function (st, ms) {
    var eps = (ms && ms.episodes) || [];
    if (!eps.length) return null;
    var p = obj(obj(st).p), seen = obj(obj(st).seen), best = null;
    eps.forEach(function (it) { var e = p[it.id]; if (e && e.pos > 0 && (!best || (e.at || 0) > (p[best.id].at || 0))) best = it; });
    if (best) return best;
    var last = -1;
    eps.forEach(function (it, i) { if (seen[it.id]) last = i; });
    for (var i = last + 1; i < eps.length; i++) if (!seen[eps[i].id]) return eps[i];
    return eps[0];
  };

  // MARK: kanaal en serie uit een item

  X.channelId = function (id) { return X.ID_PREFIX + id; };
  X.isBtvId = function (id) { return String(id == null ? '' : id).indexOf(X.ID_PREFIX) === 0; };
  X.idOf = function (id) { return X.isBtvId(id) ? String(id).slice(X.ID_PREFIX.length) : null; };
  /** Kanaal voor Live TV: één item = één kanaal, zonder gids; titel + "BingrTV". */
  /** Zenderbeeld (build 229): zwart vlak met het BingrTV-logo (SVG in web/img, relatief aan /web/). */
  X.CHANNEL_LOGO = 'img/bingrtv-channel.svg';
  /** Build 229: de zenderbalk toont "BingrTV" met het logo; de grote kaart/het beeldvak toont de cover (16:9) met de videotitel (programTitle) als programma. */
  X.channel = function (item, hd) {
    return {
      id: X.channelId(item.id), name: X.NAME, programTitle: item.title, cover: item.cover || null, group: X.NAME, logo: X.CHANNEL_LOGO, number: null,
      streamURL: X.videoURL(item, hd), description: item.description || '', catchupDays: 0,
      _btv: { id: item.id, surface: 'live' }
    };
  };
  /** Serie voor Series: poster = cover, één seizoen met één aflevering "Aflevering 1" (= de mp4). */
  X.series = function (item, hd) {
    return {
      id: X.channelId(item.id), title: item.title, poster: item.poster || item.cover || null, plot: item.description || '', group: X.NAME,
      _btv: { id: item.id, surface: 'series' },
      episodes: [{ id: X.channelId(item.id), season: 1, number: 1, title: '', streamURL: X.videoURL(item, hd) }]
    };
  };
  /**
   * Serie (UI-vorm) uit een model-serie: poster = poster ?? cover van de SERIE; afleveringen met eigen titel, beschrijving,
   * afleveringscover (still) en stream. Een losse video blijft "Aflevering 1" zonder eigen aflevering-titel.
   * labelFn(season, episode, loose) geeft het label ("Seizoen 1 · Aflevering 2"), episodeFn(n) "Aflevering n" (losse video).
   */
  X.seriesOf = function (ms, hd, labelFn) {
    var s = { id: X.channelId(ms.id), title: ms.title, poster: ms.poster || ms.cover || null, plot: ms.description || '', group: X.NAME,
      _btv: { id: ms.id, surface: 'series' }, episodes: [] };
    ms.episodes.forEach(function (it) {
      var ep = { id: X.channelId(it.id), season: it.season, number: it.episode, title: ms.loose ? '' : it.title, still: it.cover || null,
        description: ms.loose ? '' : it.description, streamURL: X.videoURL(it, hd), _btv: { id: it.id, surface: 'series' } };
      ep._item = X.episodeItem(it, hd, labelFn ? labelFn(it.season, it.episode, ms.loose) : '', ms);
      s.episodes.push(ep);
    });
    return s;
  };
  /** Speler-item voor de aflevering van de serie (zelfde vorm als B.player.episodeItem). ms = model-serie (build 228). */
  X.episodeItem = function (item, hd, episodeLabel, ms) {
    var inSeries = !!(ms && !ms.loose);
    return {
      type: 'episode', id: X.channelId(item.id), title: inSeries ? ms.title : item.title,
      subtitle: inSeries ? X.shortLabel(item.season, item.episode) + ' \u00b7 ' + item.title : 'S1:E1 \u00b7 ' + (episodeLabel || 'Episode 1'),
      streamURL: X.videoURL(item, hd), artwork: (inSeries && ms ? ms.poster || ms.cover : null) || item.cover || null, seriesID: null,
      season: inSeries ? item.season : 1, episode: inSeries ? item.episode : 1,
      imdbID: null, tmdb: null, stremio: null, year: null, _src: null,
      _btv: { id: item.id, surface: 'series' }
    };
  };
  /** {id, surface} als dit speler-item (of zijn zender) een BingrTV-item is, anders null. */
  X.infoOf = function (item) {
    if (!item) return null;
    if (item._btv) return item._btv;
    if (item.channel && item.channel._btv) return item.channel._btv;
    return null;
  };

  // MARK: sleutels in het profiel (build 229): Mijn lijst, voortgang en gezien staan in het gewone profiel van het account

  /** Vaste tekst voor de "server" in sleutels en voor playlistID van voortgang. Geen echte server. */
  X.PLAYLIST = 'bingrtv';
  X.KEY_PREFIX = 'bingrtv:';
  /** Vlag (B.store) van de eenmalige migratie van de lokale opslag naar het profiel. */
  X.MIGRATED_KEY = 'bingrtv.migrated229';
  function lowerS(v) { return String(v == null ? '' : v).toLowerCase(); }
  /** Sleutel in myList (serie-uuid, of video-uuid bij een losse video) en in watched (video-uuid): `bingrtv|bingrtv:<uuid>`. */
  X.listKey = function (id) { return X.PLAYLIST + '|' + X.KEY_PREFIX + id; };
  X.watchedKey = X.listKey;
  /** Sleutel in progress: `bingrtv:<video-uuid>`. */
  X.progressKey = function (videoId) { return X.KEY_PREFIX + videoId; };
  /** Is dit een sleutel van BingrTV (`<server>|<item>` met server "bingrtv", hoofdletterongevoelig)? Nooit weggooien of als server behandelen. */
  X.isKey = function (k) { var s = String(k == null ? '' : k), i = s.indexOf('|'); return i > 0 && lowerS(s.slice(0, i)) === X.PLAYLIST; };
  /** Is dit de "server" bingrtv (playlistID of server-id)? Geen echte server: niet openen, tellen of in een keuze tonen. */
  X.isServerId = function (sid) { return lowerS(sid) === X.PLAYLIST; };
  /** uuid uit `bingrtv|bingrtv:<uuid>`, anders null. */
  X.idOfKey = function (k) {
    if (!X.isKey(k)) return null;
    var s = String(k), rest = s.slice(s.indexOf('|') + 1);
    return lowerS(rest.slice(0, X.KEY_PREFIX.length)) === X.KEY_PREFIX && rest.length > X.KEY_PREFIX.length ? rest.slice(X.KEY_PREFIX.length) : null;
  };
  /** uuid uit een progress-sleutel `bingrtv:<uuid>`, anders null. */
  X.idOfProgressKey = function (k) {
    var s = String(k == null ? '' : k);
    return lowerS(s.slice(0, X.KEY_PREFIX.length)) === X.KEY_PREFIX && s.length > X.KEY_PREFIX.length ? s.slice(X.KEY_PREFIX.length) : null;
  };

  X.SAVE_EVERY = 10;
  X.MIN_DURATION = 60;
  X.SEEN_FRAC = 0.95;
  X.MIN_FRAC = 0.02;
  function obj(o) { return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  /**
   * Wat te doen met de stand van een video: 'skip' (korter dan 60 s of minder dan 2%), 'seen' (95% of meer: gezien, voortgang
   * weg) of 'saved' (voortgang bewaren).
   */
  X.progressAction = function (pos, dur) {
    if (!(dur >= X.MIN_DURATION) || !isFinite(dur) || !(pos >= 0)) return 'skip';
    var f = pos / dur;
    if (f >= X.SEEN_FRAC) return 'seen';
    return f < X.MIN_FRAC ? 'skip' : 'saved';
  };
  /** "<serietitel> S1 E2" voor de titel van een voortgangsitem; een losse video houdt zijn eigen titel. */
  X.progressTitle = function (item, ms) {
    return ms && !ms.loose ? ms.title + ' ' + X.shortLabel(item.season, item.episode) : (item ? item.title : '');
  };
  /**
   * Voortgangsitem voor het profiel (zoals D.setProgress het wil): seconden, fraction 0..1, titel, playlistID "bingrtv" en
   * show (serie-uuid, of video-uuid bij een losse video), season en episode. `updated` (ms) alleen als at is gegeven.
   */
  X.progressEntry = function (item, ms, pos, dur, at) {
    var e = { position: pos, fraction: dur > 0 ? Math.max(0, Math.min(1, pos / dur)) : 0, title: X.progressTitle(item, ms),
      playlistID: X.PLAYLIST, show: ms ? ms.id : item.id, season: ms && !ms.loose ? item.season : 1, episode: ms && !ms.loose ? item.episode : 1 };
    if (at > 0) e.updated = at;
    return e;
  };
  /**
   * Staat voor pickEpisode/episodeRow uit het profiel: {p: {videoId: {pos, dur, at}}, seen: {videoId: tijd}}.
   * progress = D.progressList() ([{key, e}]); isSeen(videoId) = staat in watched. ids = video-uuid's van de serie(s).
   */
  X.stateFromProfile = function (progress, ids, isSeen) {
    var out = { v: 1, p: {}, seen: {}, list: {} };
    (progress || []).forEach(function (pe) {
      var e = pe && pe.e, id = X.idOfProgressKey(pe && pe.key);
      if (!e || !id || lowerS(e.playlistID) !== X.PLAYLIST) return;
      var pos = +e.position || 0, dur = e.fraction > 0 ? pos / e.fraction : 0;
      if (pos > 0) out.p[id] = { pos: pos, dur: dur, at: +e.updated || 0 };
    });
    (ids || []).forEach(function (id) { if (isSeen && isSeen(id)) out.seen[id] = 1; });
    return out;
  };
  /** Waar hervatten (seconden), anders 0. */
  X.resumeAt = function (st, id) { var e = obj(obj(st).p)[id]; return e && e.pos > 5 ? e.pos : 0; };
  /**
   * Verder kijken per serie (build 228, nu uit het profiel): de laatst bekeken onafgemaakte aflevering per serie, laatst
   * bekeken eerst. Geeft [{series, item (aflevering), pos, dur, fraction, at}]; video's die niet in Series staan tellen niet
   * (blijven wel in het profiel staan).
   */
  X.continueEntries = function (st, model, max) {
    var p = obj(obj(st).p), seen = obj(obj(st).seen), used = Object.create(null), out = [];
    Object.keys(p).filter(function (id) { return model && model.byId[id] && p[id].pos > 0 && !seen[id]; })
      .sort(function (a, b) { return (p[b].at || 0) - (p[a].at || 0); }).forEach(function (id) {
        var it = model.byId[id], ms = X.seriesOfItem(model, it);
        if (!ms || used[ms.id]) return;
        used[ms.id] = 1;
        out.push({ series: ms, item: it, pos: p[id].pos, dur: p[id].dur, fraction: p[id].dur > 0 ? p[id].pos / p[id].dur : 0, at: p[id].at || 0 });
      });
    return out.slice(0, max || 20);
  };
  /**
   * Mijn lijst uit het profiel: entries = [{key, at}] (D.setEntries('myList')); alleen sleutels van BingrTV waarvan de serie
   * (serie-uuid, of video-uuid bij een losse video) in het model staat. Nieuwste eerst, zonder dubbele.
   * Wat niet getoond kan worden (serie weg of niet zichtbaar) blijft gewoon in het profiel staan.
   */
  X.listEntries = function (entries, model) {
    var seen = Object.create(null), out = [];
    (entries || []).forEach(function (e) {
      var id = e && X.idOfKey(e.key), ms = id && model && model.seriesById[id];
      if (!ms || seen[ms.id]) return;
      seen[ms.id] = 1;
      out.push({ series: ms, at: +e.at || 0 });
    });
    return out.sort(function (a, b) { return b.at - a.at; });
  };
  /**
   * Een lijst tegels (elk met _at, tijd in Mijn lijst) en BingrTV-tegels mengen op tijd, nieuwste eerst. Tegels zonder
   * bekende tijd erven die van de vorige (de bestaande volgorde blijft).
   */
  X.mergeList = function (tiles, atOf, extra) {
    extra = (extra || []).slice().sort(function (a, b) { return b._at - a._at; });
    var out = [], bi = 0, prev = Infinity;
    (tiles || []).forEach(function (t) {
      var at = atOf(t);
      if (!(at >= 0)) at = prev === Infinity ? 0 : prev;
      while (bi < extra.length && extra[bi]._at > at) out.push(extra[bi++]);
      out.push(t);
      prev = at;
    });
    while (bi < extra.length) out.push(extra[bi++]);
    return out;
  };

  // MARK: eenmalige migratie van de lokale opslag (build 226-228: `bingrtv.local.v1`) naar het profiel

  X.LOCAL_KEY = 'bingrtv.local.v1';
  X.localEmpty = function () { return { v: 1, p: {}, seen: {}, list: {} }; };
  /** Bewaarde (oude lokale) waarde naar een geldige staat (ongeldige delen vallen weg). */
  X.localNormalize = function (raw) {
    var r = obj(raw), out = X.localEmpty();
    var p = obj(r.p);
    Object.keys(p).forEach(function (id) {
      var e = obj(p[id]);
      if (e.pos >= 0 && e.dur >= X.MIN_DURATION && e.pos < e.dur) out.p[id] = { pos: +e.pos, dur: +e.dur, at: +e.at || 0 };
    });
    ['seen', 'list'].forEach(function (k) { var o = obj(r[k]); Object.keys(o).forEach(function (id) { if (isFinite(+o[id])) out[k][id] = +o[id]; }); });
    return out;
  };
  X.localIsEmpty = function (st) { var s = X.localNormalize(st); return !Object.keys(s.p).length && !Object.keys(s.seen).length && !Object.keys(s.list).length; };
  /**
   * Plan voor de migratie: {list: [{id, at}], progress: [{key, e}], seen: [{id, at}]} met de tijden uit de lokale opslag
   * (anders nu). Voortgang heeft de serie nodig (titel/show): zonder model of zonder die video wordt ze niet overgezet.
   * De lijst en gezien-markeringen gaan altijd mee (de sleutel blijft bestaan, ook als de serie er (nog) niet is).
   */
  X.migrationPlan = function (raw, model, now) {
    var st = X.localNormalize(raw), out = { list: [], progress: [], seen: [] };
    now = now > 0 ? now : Date.now();
    Object.keys(st.list).forEach(function (id) { out.list.push({ id: id, at: st.list[id] > 0 ? st.list[id] : now }); });
    Object.keys(st.seen).forEach(function (id) { out.seen.push({ id: id, at: st.seen[id] > 0 ? st.seen[id] : now }); });
    Object.keys(st.p).forEach(function (id) {
      var it = model && model.byId[id], ms = it && X.seriesOfItem(model, it);
      if (!it || !ms || st.seen[id]) return;
      out.progress.push({ key: X.progressKey(id), e: X.progressEntry(it, ms, st.p[id].pos, st.p[id].dur, st.p[id].at > 0 ? st.p[id].at : now) });
    });
    return out;
  };

  /**
   * Build 230: volgorde van de BingrTV-video's in de Live TV-gids, oud naar nieuw: eerst `sort` oplopend, bij gelijke
   * `sort` de omgekeerde serverlijst (de server geeft de nieuwste eerst).
   */
  X.guideOrder = function (items) {
    return (items || []).map(function (it, i) { return { it: it, i: i }; }).sort(function (a, b) {
      var sa = Number(a.it.sort), sb = Number(b.it.sort);
      if (sa !== sb) return sa - sb;
      return b.i - a.i;
    }).map(function (x) { return x.it; });
  };
  /** Build 230: alle BingrTV-zenders (al op volgorde) bovenaan een lijst (zonder dubbele, de lijst zelf blijft ongemoeid). */
  X.pinAll = function (chs, list) {
    if (!chs || !chs.length) return list;
    var ids = Object.create(null);
    chs.forEach(function (c) { ids[c.id] = 1; });
    return chs.concat((list || []).filter(function (c) { return chs.indexOf(c) < 0 && !(c && ids[c.id]); }));
  };
  /**
   * Build 231: nagebootste tijdlijn van één BingrTV-zender. De video's (op volgorde, oud naar nieuw) delen de lokale dag in
   * gelijke blokken (1440/n minuten, minimaal 1), vanaf lokaal middernacht; het laatste blok loopt tot de volgende dag.
   * Geeft [{item, start, end}] voor de dag waarin `at` (ms) valt, verschoven met `dayOffset` dagen.
   */
  X.daySlots = function (ordered, at, dayOffset) {
    var n = (ordered || []).length;
    if (!n) return [];
    var d = new Date(at);
    var day0 = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (dayOffset || 0)).getTime();
    var day1 = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (dayOffset || 0) + 1).getTime();
    var slotMs = Math.max(60000, Math.floor(1440 * 60000 / n)), out = [];
    for (var i = 0; i < n; i++) {
      var s = day0 + i * slotMs;
      if (s >= day1) break;
      var e = i === n - 1 ? day1 : Math.min(day1, s + slotMs);
      out.push({ item: ordered[i], start: s, end: e });
    }
    if (out.length) out[out.length - 1].end = day1;
    return out;
  };
  /** De video die nu loopt (blok waarin `at` valt), of null zonder video's. */
  X.nowItem = function (ordered, at) {
    var slots = X.daySlots(ordered, at, 0);
    for (var i = 0; i < slots.length; i++) if (at >= slots[i].start && at < slots[i].end) return slots[i].item;
    return slots.length ? slots[slots.length - 1].item : null;
  };
  /** Programma's (gids) van de BingrTV-zender voor gisteren, vandaag en morgen; cover als beeld, videotitel als titel. */
  X.guidePrograms = function (ordered, channelId, at) {
    var out = [];
    for (var k = -1; k <= 1; k++) X.daySlots(ordered, at, k).forEach(function (sl) {
      out.push({ channelID: channelId, title: sl.item.title, description: sl.item.description || '', start: sl.start, end: sl.end,
        archive: false, image: sl.item.cover || null, _btvItem: sl.item });
    });
    return out;
  };
  /** Id van de ene vaste BingrTV-zender in Live TV. */
  X.GUIDE_ID = X.ID_PREFIX + 'guide';
  /** Eerste BingrTV-zender vastgepind bovenaan een lijst (zonder dubbele, de lijst zelf blijft ongemoeid). */
  X.pinFirst = function (ch, list) {
    if (!ch) return list;
    return [ch].concat((list || []).filter(function (c) { return c !== ch && !(c && c.id === ch.id); }));
  };
  /**
   * Twee lijsten kaarten mengen op laatst bekeken (veld _at, nieuwste eerst). Kaarten zonder _at (bv. nieuwe afleveringen)
   * blijven in hun eigen volgorde achteraan; gelijke tijden houden de volgorde (eerst de gewone kaarten).
   */
  X.mergeByTime = function (a, b) {
    var all = (a || []).map(function (c, i) { return { c: c, i: i }; }).concat((b || []).map(function (c, i) { return { c: c, i: 1e6 + i }; }));
    var timed = all.filter(function (e) { return e.c._at > 0; }).sort(function (x, y) { return (y.c._at - x.c._at) || (x.i - y.i); });
    var plain = all.filter(function (e) { return !(e.c._at > 0); }).sort(function (x, y) { return x.i - y.i; });
    return timed.concat(plain).map(function (e) { return e.c; });
  };

  // MARK: apparaat en platform voor de sessie-events

  /** Platform van de event: "windows" in de Windows-app (Tauri-schil), anders "web". */
  X.platform = function (isWindowsApp, tauri) { return isWindowsApp || tauri ? 'windows' : 'web'; };
  /** Toegestane tekens voor het apparaat (letters, cijfers, spatie , . - _), hooguit 40 tekens. */
  X.cleanDevice = function (s) {
    var out = String(s == null ? '' : s).replace(/[^\p{L}\p{N} ,.\-_]+/gu, ' ').replace(/\s+/g, ' ').trim();
    return out.length > 40 ? out.slice(0, 40).trim() : out;
  };
  /** Korte aanduiding zonder user-agent: "Chrome op Windows", in de Windows-app "Windows-app". */
  X.deviceLabel = function (agent, isApp) {
    if (isApp) return 'Windows-app';
    var a = agent || {}, b = String(a.browser || '').trim(), o = String(a.os || '').trim();
    var s = b && o ? b + ' op ' + o : (b || o || 'Browser');
    return X.cleanDevice(s) || 'Browser';
  };

  // MARK: sessie-events

  /** Body van {action:"event"}; seconds is een geheel getal >= 0. */
  X.eventBody = function (s, platform, device, seconds) {
    return {
      action: 'event', session: s.session, item: s.item, surface: s.surface === 'series' ? 'series' : 'live',
      platform: platform, device: device, seconds: Math.max(0, Math.floor(seconds || 0))
    };
  };
  /**
   * Eén afspeelsessie per item: bij het begin (seconds 0), daarna elke 60 s kijktijd en bij stoppen. Hetzelfde item blijft
   * dezelfde sessie (opnieuw proberen, verbinding herstellen); een ander item sluit de vorige af.
   * deps: {send(body), uuid(), platform, device (functie of tekst)}.
   */
  X.makeTracker = function (deps) {
    var cur = null;
    function dev() { return typeof deps.device === 'function' ? deps.device() : deps.device; }
    function plat() { return typeof deps.platform === 'function' ? deps.platform() : deps.platform; }
    function post() {
      cur.lastSent = cur.seconds;
      try { deps.send(X.eventBody(cur, plat(), dev(), cur.seconds)); } catch (e) { /* stil */ }
    }
    var t = {
      begin: function (id, surface) {
        if (cur && cur.item === id) return false;
        t.end();
        cur = { session: deps.uuid(), item: id, surface: surface, seconds: 0, lastSent: -1 };
        post();
        return true;
      },
      /** Elke seconde dat er beeld speelt. */
      tick: function () {
        if (!cur) return;
        cur.seconds++;
        if (cur.seconds - cur.lastSent >= X.EVERY) post();
      },
      end: function () {
        if (!cur) return;
        if (cur.seconds !== cur.lastSent) post();
        cur = null;
      },
      current: function () { return cur ? { session: cur.session, item: cur.item, seconds: cur.seconds } : null; }
    };
    return t;
  };

  // MARK: watermerk

  /**
   * Plek van het watermerk binnen de speler: het videovlak is het beeld zoals `object-fit: contain` het in de speler
   * (cw x ch) zet; de breedte is 15% van de breedte van dat vlak, de marge 3% van die breedte vanaf boven en rechts.
   * Zonder bekende videomaten (vw/vh) geldt de hele speler. Geeft {left, top, width, height} in pixels.
   */
  X.watermarkBox = function (cw, ch, vw, vh) {
    cw = Math.max(0, +cw || 0); ch = Math.max(0, +ch || 0);
    var x = 0, y = 0, w = cw, h = ch;
    if (vw > 0 && vh > 0 && cw > 0 && ch > 0) {
      var s = Math.min(cw / vw, ch / vh);
      w = vw * s; h = vh * s; x = (cw - w) / 2; y = (ch - h) / 2;
    }
    var width = w * X.WATERMARK.widthFrac, margin = w * X.WATERMARK.marginFrac;
    return { left: x + w - width - margin, top: y + margin, width: width, height: width / X.LOGO_RATIO };
  };
})(typeof window !== 'undefined' ? window : globalThis);
