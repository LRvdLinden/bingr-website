/*
 * Bingr web, build 226: BingrTV (eigen content van Bingr, mp4's op bingrtv.bingr.online). Pure logica (geen DOM), getest in
 * tools/test/build226_test.js. De schermen en de koppeling met speler, Live TV en Series staan in build226ui.js.
 *
 * - Lijst: Supabase-functie `bingrtv` {action:"list"} -> items {id, title, description, cover, video, videoHd, sort} + ttl (s);
 *   de links zijn ondertekend en 6 uur geldig, de lijst wordt bij start en bij een 403 vernieuwd.
 * - Eén item = één kanaal in Live TV (categorie BingrTV) en één serie in Series (1 seizoen, 1 aflevering).
 * - Alleen met minstens één server, nooit in een kinderprofiel, uit te zetten (opslagsleutel `bingrtv.enabled`, standaard aan).
 * - Sessie-events {action:"event"} anoniem: geen account-id, e-mail of user agent; apparaat = korte aanduiding ("Chrome op Windows").
 * - Watermerk tijdens het afspelen: rechtsboven, 15% van de breedte van het videovlak, dekking 0,58, niet klikbaar.
 */
(function (root) {
  'use strict';
  var B = root.B = root.B || {};
  var X = B.b226 = B.b226 || {};

  X.FUNCTION = 'bingrtv';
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
  X.normalizeItem = function (it) {
    if (!it || typeof it !== 'object') return null;
    var id = text(it.id, 80), title = text(it.title, 200);
    if (!id || !title || !isHttps(it.video)) return null;
    var sort = Number(it.sort);
    return {
      id: id, title: title, description: text(it.description, 2000),
      cover: isHttps(it.cover) ? it.cover : '', poster: isHttps(it.poster) ? it.poster : null, video: it.video, videoHd: isHttps(it.videoHd) ? it.videoHd : null,
      sort: isFinite(sort) ? sort : 100
    };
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
    return { items: items, ttl: ttl, at: now, expires: now + ttl * 1000 };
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

  // MARK: kanaal en serie uit een item

  X.channelId = function (id) { return X.ID_PREFIX + id; };
  X.isBtvId = function (id) { return String(id == null ? '' : id).indexOf(X.ID_PREFIX) === 0; };
  X.idOf = function (id) { return X.isBtvId(id) ? String(id).slice(X.ID_PREFIX.length) : null; };
  /** Kanaal voor Live TV: één item = één kanaal, zonder gids; titel + "BingrTV". */
  X.channel = function (item, hd) {
    return {
      id: X.channelId(item.id), name: item.title, group: X.NAME, logo: item.cover || null, number: null,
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
  /** Speler-item voor de aflevering van de serie (zelfde vorm als B.player.episodeItem). */
  X.episodeItem = function (item, hd, episodeLabel) {
    return {
      type: 'episode', id: X.channelId(item.id), title: item.title, subtitle: 'S1:E1 · ' + (episodeLabel || 'Episode 1'),
      streamURL: X.videoURL(item, hd), artwork: item.cover || null, seriesID: null, season: 1, episode: 1,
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

  // MARK: lokale voortgang en Mijn lijst (alleen in deze browser; nooit via het account, TMDB of Trakt)

  X.LOCAL_KEY = 'bingrtv.local.v1';
  X.SAVE_EVERY = 10;
  X.MIN_DURATION = 60;
  X.SEEN_FRAC = 0.95;
  X.MIN_FRAC = 0.02;
  X.localEmpty = function () { return { v: 1, p: {}, seen: {}, list: {} }; };
  function obj(o) { return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; }
  /** Bewaarde waarde naar een geldige staat (ongeldige delen vallen weg). */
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
  /**
   * Voortgang bijwerken (nieuwe staat; de oude blijft ongemoeid). Video korter dan 60 s of minder dan 2% = niets bewaren,
   * 95% of meer = gezien (voortgang weg), anders bewaren.
   */
  X.progressUpdate = function (st, id, pos, dur, now) {
    var out = X.localNormalize(st);
    if (!id || !(dur >= X.MIN_DURATION) || !isFinite(dur) || !(pos >= 0)) return { state: out, action: 'skip' };
    var f = pos / dur;
    if (f >= X.SEEN_FRAC) { delete out.p[id]; out.seen[id] = now; return { state: out, action: 'seen' }; }
    if (f < X.MIN_FRAC) return { state: out, action: 'skip' };
    out.p[id] = { pos: pos, dur: dur, at: now };
    return { state: out, action: 'saved' };
  };
  /** Waar hervatten (seconden), anders 0. */
  X.resumeAt = function (st, id) { var e = obj(obj(st).p)[id]; return e && e.pos > 5 ? e.pos : 0; };
  /** Onafgemaakte items die nog in de lijst van de server staan, laatst bekeken eerst (hooguit max). */
  X.continueItems = function (st, items, max) {
    var p = obj(obj(st).p), byId = Object.create(null);
    (items || []).forEach(function (it) { byId[it.id] = it; });
    return Object.keys(p).filter(function (id) { return byId[id] && p[id].pos > 0; })
      .sort(function (a, b) { return (p[b].at || 0) - (p[a].at || 0); }).slice(0, max || 20)
      .map(function (id) { return { item: byId[id], pos: p[id].pos, dur: p[id].dur, fraction: p[id].pos / p[id].dur }; });
  };
  X.inList = function (st, id) { return !!obj(obj(st).list)[id]; };
  X.toggleList = function (st, id, now) {
    var out = X.localNormalize(st);
    if (out.list[id]) delete out.list[id]; else out.list[id] = now;
    return out;
  };
  /** Mijn lijst-items die nog in de lijst staan, laatst toegevoegd eerst. */
  X.listItems = function (st, items) {
    var l = obj(obj(st).list);
    return (items || []).filter(function (it) { return l[it.id]; }).sort(function (a, b) { return l[b.id] - l[a.id]; });
  };
  /** Items die niet meer in de lijst staan opruimen; een lege of mislukte lijst (geen items) wist nooit iets. */
  X.prune = function (st, items) {
    var out = X.localNormalize(st);
    if (!items || !items.length) return out;
    var ok = Object.create(null);
    items.forEach(function (it) { ok[it.id] = 1; });
    ['p', 'seen', 'list'].forEach(function (k) { Object.keys(out[k]).forEach(function (id) { if (!ok[id]) delete out[k][id]; }); });
    return out;
  };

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
