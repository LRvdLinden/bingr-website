/*
 * Bingr web, build 226: BingrTV, schermen en koppelingen (de pure logica staat in build226.js).
 * - Lijst van de server (functie `bingrtv`), bij start, bij bijna verlopen links en bij een fout (403) vernieuwd.
 * - Live TV: categorie BingrTV met het logo, één kanaal per item. Series: rij/categorie BingrTV, één serie per item.
 * - Detailpagina #/btv/<id> (serie met één aflevering), watermerk en sessie-events in de speler.
 * - Schakelaar BingrTV in Instellingen (B.store `bingrtv.enabled`, standaard aan).
 * Geen inline scripts of styles: maten via element.style, de rest in css/web.css.
 */
(function () {
  'use strict';
  var B = window.B, X = B.b226, U = B.ui, D = B.data, Lib = B.lib, S = B.screens, A = B.account;
  var h = U.h, R = U.router;
  var L = function () { return B.L.apply(null, arguments); };
  var UI = B.b226ui = {};

  /** Logo (SVG-bestand in web/img; relatief aan /web/). */
  UI.LOGO = 'img/bingrtv-logo.svg';

  var st = { list: null, inflight: null, started: false, channels: [], series: [], byId: Object.create(null), model: null, seriesById: Object.create(null), hd: null };

  // MARK: beschikbaar?

  UI.enabled = function () { return X.isEnabled(B.store.get(X.STORE_KEY, true)); };
  UI.setEnabled = function (on) {
    B.store.set(X.STORE_KEY, !!on);
    if (on) UI.refresh(false);
    B.emit('bingrtv');
  };
  /** Minstens één server, geen kinderprofiel en niet uitgezet. */
  UI.available = function () {
    // zonder gekozen profiel weten we nog niet of het een kinderprofiel is: dan niets tonen en niets ophalen
    if (!(B.app && B.app.profile)) return false;
    // kinderprofiel of leeftijdslimiet <= 12 (strikt filter, zoals de Apple-apps): geen BingrTV
    var kids = !!(B.app.isKids && B.app.isKids()) || !!(D.strict && D.strict(B.app.profile));
    return X.allowed({ servers: (D.sources || []).length, kids: kids, enabled: B.store.get(X.STORE_KEY, true) });
  };
  UI.hd = function () {
    var saver = false;
    try { saver = !!(B.b176ui && B.b176ui.saver && B.b176ui.saver()); } catch (e) { saver = false; }
    return X.useHd({ saver: saver, memory: navigator.deviceMemory, cores: navigator.hardwareConcurrency });
  };

  // MARK: lijst

  /** Label van een aflevering: "Seizoen 1 · Aflevering 2"; een losse video blijft "Aflevering 1". */
  function epLabel(season, episode, loose) { return loose ? L('Episode 1') : X.episodeLabel(season, episode, L); }
  UI.episodeLabel = function (season, episode) { return X.episodeLabel(season, episode, L); };
  function rebuild() {
    var hd = UI.hd(), model = X.model(st.list);
    st.hd = hd; st.model = model; st.byId = model.byId; st.seriesById = Object.create(null);
    st.channels = model.channels.map(function (it) { var c = X.channel(it, hd); c._item = it; return c; });
    st.series = model.series.map(function (ms) {
      var s = X.seriesOf(ms, hd, epLabel);
      s._ms = ms; s._item = { id: ms.id, title: ms.title };
      st.seriesById[ms.id] = s;
      return s;
    });
  }
  function sig(list) {
    if (!list) return '';
    return list.items.map(function (i) { return [i.id, i.title, i.description, i.cover, i.poster, i.video, i.videoHd, i.live, i.inSeries, i.seriesId, i.season, i.episode].join('|'); }).join('\n') + '\n--\n' +
      list.series.map(function (s) { return [s.id, s.title, s.description, s.cover, s.poster, s.sort].join('|'); }).join('\n');
  }
  /** Lijst ophalen (alleen als beschikbaar). force = bij start of na een 403. */
  UI.refresh = function (force) {
    if (!UI.available()) return Promise.resolve(false);
    if (st.inflight) return st.inflight;
    if (!X.needsRefresh(st.list, Date.now(), force)) return Promise.resolve(false);
    var url = B.config.supabaseUrl + '/functions/v1/' + X.FUNCTION;
    st.inflight = B.http(url, { method: 'POST', timeout: 15000, body: X.listBody(),
      headers: { apikey: B.config.supabaseKey, 'Content-Type': 'application/json', Accept: 'application/json' } })
      .then(function (r) {
        var list = r && r.status === 200 ? X.parseList(r.json, Date.now()) : null;
        if (!list) return false;
        var changed = sig(list) !== sig(st.list);
        st.list = list;
        local = X.prune(loadLocal(), list.items, list.series); saveLocal();
        if (changed || st.hd !== UI.hd()) { rebuild(); B.emit('bingrtv'); }
        return true;
      }, function () { return false; })
      .then(function (ok) { st.inflight = null; return ok; });
    return st.inflight;
  };
  UI.channels = function () { return UI.available() ? st.channels : []; };
  UI.series = function () { return UI.available() ? st.series : []; };
  UI.item = function (id) { return st.byId[id] || null; };
  /** Verse link voor een BingrTV-item (de lijst wordt eerst vernieuwd als de links bijna verlopen zijn). */
  UI.freshURL = function (btvId, fallback) {
    return UI.refresh(false).then(function () {
      var it = st.byId[btvId];
      return it ? X.videoURL(it, UI.hd()) : fallback;
    });
  };

  // MARK: lokaal: voortgang, Verder kijken en Mijn lijst (alleen in deze browser, nooit via het account)

  var local = null, touched = false;
  B.on('playerClosed', function () { if (touched) { touched = false; B.emit('bingrtv'); } });
  function loadLocal() { if (!local) local = X.localNormalize(B.store.get(X.LOCAL_KEY, null)); return local; }
  function saveLocal() { try { B.store.set(X.LOCAL_KEY, loadLocal()); } catch (e) { /* stil */ } }
  UI.localState = function () { return loadLocal(); };
  UI.resumeFor = function (id) { return X.resumeAt(loadLocal(), id); };
  /** Voortgang bewaren (de speler roept dit elke ~10 s en bij stoppen aan). */
  UI.saveProgress = function (id, pos, dur) {
    var r = X.progressUpdate(loadLocal(), id, pos, dur, Date.now());
    if (r.action === 'skip') return r.action;
    local = r.state; saveLocal(); touched = true;
    return r.action;
  };
  UI.inList = function (id) { return X.inList(loadLocal(), id); };
  UI.toggleList = function (id) { local = X.toggleList(loadLocal(), id, Date.now()); saveLocal(); B.emit('bingrtv'); return X.inList(local, id); };
  /** Onafgemaakte BingrTV-series als kaarten (serieposter, "S1 E2", voortgangsbalk van die aflevering); elke kaart draagt _at. */
  UI.continueCards = function () {
    if (!UI.available() || !st.model) return [];
    return X.continueEntries(loadLocal(), st.model, 20).map(function (c) {
      var ms = c.series, it = c.item, poster = ms.poster || ms.cover;
      var bar = h('div.card-progress', [h('div')]);
      bar.firstChild.style.width = Math.round(c.fraction * 100) + '%';
      var sub = ms.loose ? null : h('div.card-sub', X.shortLabel(it.season, it.episode));
      var card = h('a.card.btv-card', { href: UI.link(ms), 'aria-label': ms.title + (ms.loose ? '' : ', ' + X.shortLabel(it.season, it.episode)) + ', ' + X.NAME },
        [h('div.card-img', [U.img(poster, 'poster', ms.title), bar]), h('div.card-title', ms.title), sub]);
      card.addEventListener('click', function (e) { e.preventDefault(); UI.playEpisode(ms, it); });
      card._at = c.at || 0;
      return card;
    });
  };
  /** Rij BingrTV op Home: alle zichtbare items in de volgorde van het beheer, met het logo als titel. */
  UI.homeRow = function () {
    var list = UI.series();
    if (!list.length) return null;
    return U.row(h('span.btv-rowtitle', [UI.logoImg('row'), h('span.btv-sr', X.NAME)]), list.map(UI.card), null, R.link(['series', X.KEY]));
  };
  /** Eerste BingrTV-zender vastgepind bovenaan een zenderlijst (niet in de categorie BingrTV zelf; nooit dubbel). */
  UI.pin = function (list) {
    var ch = UI.channels();
    if (!ch.length || !list) return list;
    return X.pinFirst(ch[0], list);
  };
  /** Zaplijst voor de speler: BingrTV zapt binnen BingrTV; een gewone zender zapt zonder de vastgepinde BingrTV-zender. */
  UI.zapList = function (item, list) {
    if (!list || !list.length) return list;
    if (X.infoOf(item)) return UI.channels().length ? UI.channels() : list;
    return list.filter(function (c) { return !(c && c._btv); });
  };
  /** Series (kaarten) van Mijn lijst. */
  UI.listSeries = function () {
    if (!UI.available() || !st.model) return [];
    return X.listSeries(loadLocal(), st.model).map(function (ms) { return st.seriesById[ms.id]; }).filter(Boolean);
  };

  // MARK: logo

  UI.logoImg = function (cls) {
    var im = h('img.btv-logo' + (cls ? '.btv-l-' + cls : ''), { src: UI.LOGO, alt: X.NAME, decoding: 'async', draggable: 'false' });
    return im;
  };

  // MARK: serie-kaart en detailpagina

  UI.link = function (item) { return R.link(['btv', item.id]); };
  UI.card = function (s) {
    var it = s._item;
    var img = h('div.card-img', [U.img(s.poster, 'poster', it.title)]);
    return h('a.card.btv-card', { href: UI.link(it), 'aria-label': it.title + ', ' + X.NAME }, [img, h('div.card-title', it.title)]);
  };
  UI.row = function () {
    var list = UI.series();
    if (!list.length) return null;
    var title = h('span.btv-rowtitle', [UI.logoImg('row'), h('span.btv-sr', X.NAME)]);
    return U.row(title, list.map(UI.card), null, R.link(['series', X.KEY]));
  };
  /** Speel een aflevering (ms = model-serie) af met de afleveringen van de serie als wachtrij; eerst de links zo nodig vernieuwen. */
  UI.playEpisode = function (ms, ep) {
    UI.freshURL(ep.id, ep.video).then(function (u) {
      var hd = UI.hd(), curMs = (st.model && st.model.seriesById[ms.id]) || ms, cur = st.byId[ep.id] || ep;
      var s = X.seriesOf(curMs, hd, epLabel), hit = null;
      s.episodes.forEach(function (e) { if (e._btv.id === cur.id) hit = e; });
      if (!hit) return;
      var item = hit._item;
      if (u) item.streamURL = u;
      B.player.open(item, s.episodes.length > 1 ? { episodes: s.episodes } : {});
    });
  };
  UI.playChannel = function (ch, list) { UI.refresh(false).then(function () { B.player.playChannel(ch, list); }); };

  S.navOwner.btv = 'series';
  function shareBtn(it) {
    // serie-uuid, of de video-uuid bij een losse video (build 228)
    var d = X.shareData(it, function (t) { return L('Series tip: %@', t); });
    return d && B.titleLink ? U.button(L('Share'), function () { B.titleLink.sharePayload(d); }, { icon: 'share' }) : null;
  }
  /** Rij van één aflevering op de seriepagina: nummer, afleveringscover, titel, label, beschrijving, voortgang en gezien. */
  function episodeRow(ms, it, local) {
    var pr = local.p[it.id], seen = !!local.seen[it.id];
    var title = ms.loose ? L('Episode 1') : it.title;
    var kids = [h('span.btv-ep-n', String(ms.loose ? 1 : it.episode))];
    if (!ms.loose) kids.push(h('div.btv-ep-img', [U.img(it.cover, 'still', it.title), seen ? U.icon('checkCircleFill', 'btv-ep-seen') : null]));
    var txt = [h('span.btv-ep-t', title)];
    if (!ms.loose) txt.push(h('span.btv-ep-l.muted.small', X.episodeLabel(it.season, it.episode, L)));
    if (!ms.loose && it.description) txt.push(h('span.btv-ep-d.muted.small', it.description));
    if (pr && pr.dur > 0) {
      var bar = h('span.card-progress.inline', [h('div')]);
      bar.firstChild.style.width = Math.round(Math.max(0, Math.min(1, pr.pos / pr.dur)) * 100) + '%';
      txt.push(bar);
    }
    kids.push(h('span.btv-ep-txt', txt));
    kids.push(U.icon('play', 'btv-ep-ic'));
    var b = h('button.btv-ep', { type: 'button', 'aria-label': (ms.loose ? L('Season %d', 1) + ', ' : X.episodeLabel(it.season, it.episode, L) + ', ') + title }, kids);
    b.addEventListener('click', function () { UI.playEpisode(ms, it); });
    return b;
  }
  S.pages.btv = function (r) {
    var key = r.parts[1] || '';
    var el = h('div.page.detail.btv-page');
    var pg = { el: el, title: X.NAME };
    function draw() {
      U.clear(el);
      if (!UI.available()) { R.go('/home', true); return; }
      // de sleutel is een serie-uuid of de uuid van een afleveringsvideo (gedeelde link)
      var ms = st.model ? X.resolve(st.model, key) : null;
      if (!ms) {
        el.appendChild(h('div.state', [U.spinner ? U.spinner() : null, h('p.muted', L('Loading…'))]));
        // onbekend of niet zichtbaar (ook een gedeelde link van iemand anders): stil naar Home
        UI.refresh(true).then(function () { if (st.model && X.resolve(st.model, key)) draw(); else R.go('/home', true); }, function () { R.go('/home', true); });
        return;
      }
      var local = loadLocal();
      pg.title = ms.title;
      var poster = h('div.btv-poster', [U.img(ms.poster || ms.cover, 'poster', ms.title)]);
      var pick = X.pickEpisode(local, ms), resuming = !!(pick && local.p[pick.id]);
      var play = U.button(resuming ? L('Resume') : L('Play'), function () { UI.playEpisode(ms, pick); }, { primary: true, icon: 'play' });
      el.appendChild(h('div.btv-hero', [poster, h('div.btv-info', [
        UI.logoImg('hero'), h('h1.btv-title', ms.title),
        ms.description ? h('p.btv-desc', ms.description) : null,
        h('div.btv-acts', [play, U.plusCheckButton('mylist', L('My List'), UI.inList(ms.id), function () { return UI.toggleList(ms.id); }), shareBtn(ms)])])]));
      X.seasons(ms).forEach(function (se) {
        el.appendChild(h('h2.row-title.btv-season', L('Season %d', se.season)));
        el.appendChild(h('div.btv-eps', se.episodes.map(function (it) { return episodeRow(ms, it, local); })));
      });
    }
    pg.onBingrTV = draw;
    draw();
    return pg;
  };

  // MARK: instellingen

  /** Rij BingrTV (schakelaar) in Instellingen → Algemeen; alleen met een server en niet in een kinderprofiel. */
  UI.settingsRow = function (sec, row, render) {
    if (!(B.app && B.app.profile) || (B.app.isKids && B.app.isKids()) || (D.strict && D.strict(B.app.profile)) || !(D.sources || []).length) return;
    var on = UI.enabled();
    row(sec, X.NAME, null, function () { UI.setEnabled(!on); render(); },
      { toggle: on, lead: UI.logoImg('st'), sub: L('Videos from Bingr in Live TV and Series. Only shown when you have added a server.') });
  };

  // MARK: speler (watermerk, sessie-events)

  function uuid() {
    try { if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID(); } catch (e) { /* verder */ }
    var b = new Uint8Array(16);
    try { window.crypto.getRandomValues(b); } catch (e2) { for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); }
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var s = '';
    for (var j = 0; j < 16; j++) { s += (b[j] < 16 ? '0' : '') + b[j].toString(16); if (j === 3 || j === 5 || j === 7 || j === 9) s += '-'; }
    return s;
  }
  UI.platform = function () { return X.platform(B.isWindowsApp, !!window.__TAURI__); };
  UI.device = function () {
    var isApp = UI.platform() === 'windows';
    return X.deviceLabel(!isApp && A && A.agent ? A.agent() : null, isApp);
  };
  function send(body) {
    try {
      window.fetch(B.config.supabaseUrl + '/functions/v1/' + X.FUNCTION, { method: 'POST', keepalive: true, credentials: 'omit',
        headers: { 'Content-Type': 'application/json', apikey: B.config.supabaseKey }, body: JSON.stringify(body) }).catch(function () { /* stil */ });
    } catch (e) { /* stil */ }
  }
  UI.tracker = X.makeTracker({ send: send, uuid: uuid, platform: UI.platform, device: UI.device });

  /**
   * Watermerk in het spelerscherm (root = div.player, video = <video>): rechtsboven in het videovlak, niet klikbaar.
   * Geeft {el, update, remove}; update() na een andere videomaat of venstergrootte.
   */
  UI.watermark = function (root, video) {
    var el = h('img.btv-watermark', { src: UI.LOGO, alt: '', 'aria-hidden': 'true', draggable: 'false', decoding: 'async' });
    el.style.opacity = String(X.WATERMARK.opacity);
    el.style.pointerEvents = 'none';
    if (video && video.nextSibling) root.insertBefore(el, video.nextSibling); else root.appendChild(el);
    function update() {
      var b = X.watermarkBox(root.clientWidth || window.innerWidth, root.clientHeight || window.innerHeight, video && video.videoWidth, video && video.videoHeight);
      el.style.left = b.left.toFixed(1) + 'px';
      el.style.top = b.top.toFixed(1) + 'px';
      el.style.width = b.width.toFixed(1) + 'px';
    }
    var onRes = function () { update(); };
    window.addEventListener('resize', onRes);
    document.addEventListener('fullscreenchange', onRes);
    if (video) { video.addEventListener('loadedmetadata', onRes); video.addEventListener('resize', onRes); }
    var ro = null;
    try { if (window.ResizeObserver) { ro = new window.ResizeObserver(onRes); ro.observe(root); } } catch (e) { ro = null; }
    update();
    return {
      el: el, update: update,
      remove: function () {
        window.removeEventListener('resize', onRes); document.removeEventListener('fullscreenchange', onRes);
        if (video) { video.removeEventListener('loadedmetadata', onRes); video.removeEventListener('resize', onRes); }
        if (ro) { try { ro.disconnect(); } catch (e) { /* stil */ } }
        if (el.parentNode) el.parentNode.removeChild(el);
      }
    };
  };

  // MARK: onafgemaakte BingrTV-items zitten in de gewone Verder kijken-rij (Home en Mijn Bingr), op laatst-bekeken-volgorde

  var baseContinue = S.continueCards;
  S.continueCardsPlain = baseContinue; // zonder BingrTV: alleen dit telt voor het slot van Verder kijken (geen Lifetime nodig voor BingrTV-voortgang alleen)
  S.continueCards = function (max) {
    max = max || 20;
    var cards = baseContinue(max), mine = UI.continueCards();
    if (!mine.length) return cards;
    return X.mergeByTime(cards, mine).slice(0, max);
  };

  // MARK: start en wissels

  function startRefresh() { if (!UI.available()) return; UI.refresh(!st.started).then(function () { st.started = true; }); }
  // bij start (bibliotheek geladen = servers bekend) en bij elk wisselen van profiel of instelling
  B.on('library', startRefresh);
  B.on('profiles', function () { rebuildSoon(); startRefresh(); });
  B.on('settings', startRefresh);
  function rebuildSoon() { B.emit('bingrtv'); }
  // links verlopen na ttl: een open tabblad ververst ze elke 10 minuten stilletjes
  setInterval(function () { if (!document.hidden) startRefresh(); }, 10 * 60 * 1000);
  setTimeout(startRefresh, 1500);
})();
