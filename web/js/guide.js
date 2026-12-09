/*
 * Build 164: tv-gids in NL-Ziet-stijl (#/guide), vanuit Live TV (knop Tv-gids).
 *   - Breed (iPad, Mac, web, Windows): titel, dagpillen en zoeken; groot live voorbeeld van de gekozen zender met
 *     "nu", tijden, "nog N min", "daarna", voortgang, Kijk live en Vanaf het begin; daaronder zenderkolommen
 *     (horizontaal scrollen, lazy) met NU als blok in de accentkleur. Kolomkop = zender kiezen, programma = programmablad.
 *   - Smal (telefoon): live vak 16:9 bovenaan (tik = volledig scherm met dezelfde stream), het programma van nu, links
 *     een strook met zenderlogo's, rechts de dagregel en de programmalijst (scrolt naar NU). Dag via het kalendericoon.
 * Live voorbeeld (B.guidePreview): hooguit één tegelijk, zonder geluid en ondertitels, via stream_start met kind
 * "preview" (telt mee voor de streamlimiet, niet voor de statistieken); niet voor Verder kijken, Trakt of de
 * geschiedenis (de speler wordt niet gebruikt). Lukt het niet, dan stil het stilstaande beeld (B.guideStills) of het logo.
 * Herinneringen (B.reminders): state-section `reminders` volgens docs/ACCOUNT.md ("Herinneringen per profiel").
 * Pure logica in guidelogic.js.
 */
(function () {
  'use strict';
  var B = window.B;
  var U = B.ui, D = B.data, A = B.account, Lib = B.lib, S = B.screens, G = B.guideLogic;
  var h = U.h, R = U.router;
  var L = function () { return B.L.apply(null, arguments); };

  function srcOf(ch) { return (ch && ch._src) || Lib.source; }
  function chKey(ch) { var s = srcOf(ch); return G.stillKey(s ? s.id : '', ch.id); }
  function pct(p, now) { return (G.progress(p, now || Date.now()) * 100) + '%'; }

  // MARK: instelling "Live voorbeeld in de gids" (per browser)

  B.guideSetting = {
    get: function () { return G.normalizeMode(D.local('guidePreview', 'wifi')); },
    set: function (v) { D.setLocal('guidePreview', G.normalizeMode(v)); },
    /** 'auto' | 'tap' | 'off' voor dit apparaat nu. */
    mode: function () { return G.previewMode(B.guideSetting.get(), G.network(navigator), false); },
    label: function (v) { return { always: L('Always'), wifi: L('Wi-Fi only'), never: L('Never') }[G.normalizeMode(v)]; }
  };

  // MARK: stilstaande beelden (IndexedDB, hooguit 200 zenders, 30 min)

  var ST = B.guideStills = {};
  var stIndex = B.store.get('guideStills', null) || {};   // {sleutel: tijd}
  var stMem = {};                                          // {sleutel: {at, d}}
  function saveIndex() { try { B.store.set('guideStills', stIndex); } catch (e) { /* stil */ } }
  /** Momentopname (jpg, ±320 breed) van een spelende <video>; lukt het niet (geen beeld, cross-origin), dan niets. */
  ST.grab = function (video, ch) {
    try {
      if (!video || !ch || !video.videoWidth || video.readyState < 2) return;
      var w = 320, hh = Math.max(1, Math.round(w * video.videoHeight / video.videoWidth));
      var c = document.createElement('canvas');
      c.width = w; c.height = hh;
      c.getContext('2d').drawImage(video, 0, 0, w, hh);
      var d = c.toDataURL('image/jpeg', 0.7);
      if (!d || d.length < 200) return;
      var k = chKey(ch), at = Date.now();
      stMem[k] = { at: at, d: d };
      stIndex[k] = at;
      B.idb.set('gstill:' + k, { at: at, d: d });
      G.pruneStills(stIndex).forEach(function (old) { delete stIndex[old]; delete stMem[old]; B.idb.del('gstill:' + old); });
      saveIndex();
      B.emit('guideStill', k);
    } catch (e) { /* tainted canvas of geen frame: overslaan */ }
  };
  /** Bruikbaar beeld (data-URL) of null; meteen uit het geheugen, anders uit IndexedDB. */
  ST.get = function (ch) {
    var k = chKey(ch), now = Date.now();
    if (!stIndex[k] || now - stIndex[k] > G.STILL_MAX_AGE) return Promise.resolve(null);
    if (stMem[k]) return Promise.resolve(G.pickStill(stMem[k], now));
    return B.idb.get('gstill:' + k).then(function (e) { if (e) stMem[k] = e; return G.pickStill(e, Date.now()); }, function () { return null; });
  };
  B.on('wipe', function () { stIndex = {}; stMem = {}; B.store.del('guideStills'); });

  // MARK: live voorbeeld (één tegelijk)

  var PV = B.guidePreview = { ch: null };
  var pv = { gen: 0, engine: null, video: null, url: null, holder: null, timer: null, ping: null, grab: null, leased: false, handing: false, muted: true };
  function clearTimers() { clearTimeout(pv.timer); clearInterval(pv.ping); clearInterval(pv.grab); pv.timer = pv.ping = pv.grab = null; }
  function setHolder(cls, on) { if (pv.holder) pv.holder.classList.toggle(cls, !!on); }
  /** Stoppen; sendStop = ook de stream afmelden (niet als de speler open is: die heeft dan de stream). */
  PV.stop = function (sendStop) {
    pv.gen++;
    clearTimers();
    if (pv.engine) { try { pv.engine.stop(); } catch (e) { /* stil */ } }
    if (pv.video && pv.video.parentNode) pv.video.parentNode.removeChild(pv.video);
    if (pv.holder) ['playing', 'buffering', 'tap'].forEach(function (c) { pv.holder.classList.remove(c); });
    if (pv.leased && sendStop && !B.player.current) A.streamStop();
    pv.leased = false;
    pv.engine = pv.video = pv.url = null;
    PV.ch = null;
  };
  PV.playing = function (ch) { return !!(pv.engine && pv.engine.started && PV.ch === ch); };
  PV.setMuted = function (m) { pv.muted = !!m; if (pv.video) pv.video.muted = pv.muted; };
  PV.muted = function () { return pv.muted; };
  /**
   * Zender in het vak `holder` laten spelen (na ±1 s). user = na een tik (ook op mobiel netwerk).
   * Speelt die zender al: alleen het beeld verplaatsen.
   */
  PV.show = function (holder, ch, user) {
    if (!holder || !ch) return;
    if (PV.ch === ch && pv.engine) {
      pv.holder = holder;
      if (pv.video && pv.video.parentNode !== holder) holder.appendChild(pv.video);
      setHolder('playing', pv.engine.started);
      return;
    }
    var keepLease = pv.leased;
    PV.stop(false);
    pv.leased = keepLease;
    pv.holder = holder;
    PV.ch = ch;
    var mode = B.guideSetting.mode();
    // build 176: geen live voorbeeld bij data besparen op een mobiel netwerk of bij een vergrendelde zender
    if (B.b176ui && (!B.b176ui.autoVideoOK() || B.b176ui.isLocked(ch, 'channel'))) mode = 'off';
    // build 226: BingrTV is een groot mp4-bestand, geen live stream: geen voorbeeld in de gids
    if (ch && ch._btv) mode = 'off';
    if (mode === 'off' || B.player.current || document.hidden) { if (pv.leased) { pv.leased = false; A.streamStop(); } return; }
    if (mode === 'tap' && !user) { setHolder('tap', true); if (pv.leased) { pv.leased = false; A.streamStop(); } return; }
    var gen = pv.gen;
    pv.timer = setTimeout(function () { begin(ch, gen); }, user ? 50 : 900);
  };
  function fail(gen) {
    if (gen !== pv.gen) return;
    var ch = PV.ch, holder = pv.holder;
    PV.stop(true);
    pv.holder = holder; PV.ch = ch;
  }
  function begin(ch, gen) {
    if (gen !== pv.gen || B.player.current) return;
    var prof = B.app.profile;
    if (!prof) return;
    var video = pv.video = h('video.gd-pv-video', { playsinline: true, 'webkit-playsinline': true, muted: true, preload: 'auto', 'aria-hidden': 'true', tabindex: '-1' });
    video.muted = pv.muted; video.defaultMuted = true;
    video.setAttribute('muted', '');
    if (pv.holder) pv.holder.appendChild(video);
    setHolder('buffering', true);
    var title = B.chanName(ch.name);
    A.streamStart(prof.id, prof.name, title, 'preview', ch.id).then(function (r) {
      if (gen !== pv.gen) return;
      if (!r || !r.ok) { fail(gen); if (r && r.activation && B.lifetime) B.lifetime.required(); return; }
      pv.leased = true;
      pv.ping = setInterval(function () {
        if (gen !== pv.gen) return;
        A.streamPing().then(function (alive) {
          if (alive === false && gen === pv.gen) A.streamStart(prof.id, prof.name, title, 'preview', ch.id).then(function (r2) { if (r2 && r2.limit) fail(gen); });
        });
      }, 30000);
    }, function () { fail(gen); });
    var item = B.player.channelItem(ch), src = srcOf(ch);
    var web = B.media && B.media.webStream ? B.media.webStream(src, item) : null;
    (web ? Promise.resolve(web) : Lib.resolveURL(item, true)).then(function (url) {
      if (gen !== pv.gen) return;
      if (!url) throw new Error('no_url');
      pv.url = url;
      var my = pv.engine = new B.player.Engine({
        buffering: function (b) { if (pv.engine === my) setHolder('buffering', b); },
        ended: function () { if (pv.engine === my) fail(gen); },
        error: function () { if (pv.engine === my) fail(gen); },
        state: B.noop, tracks: B.noop,
        needsTap: function () { if (pv.engine === my) { setHolder('buffering', false); setHolder('tap', true); } }
      }, video);
      return my.open(url, { live: true, start: 0 }).then(function () {
        if (gen !== pv.gen || pv.engine !== my) return;
        try { if (my.hls) { my.hls.subtitleDisplay = false; my.hls.subtitleTrack = -1; } } catch (e) { /* stil */ }
        video.muted = pv.muted;
        setHolder('buffering', false); setHolder('playing', true);
        setTimeout(function () { if (gen === pv.gen) ST.grab(video, ch); }, 4000);
        pv.grab = setInterval(function () { if (gen === pv.gen && !document.hidden) ST.grab(video, ch); }, 120000);
      });
    }).catch(function () { fail(gen); });
  }
  /** De lopende stream aan de speler geven ({engine, video, url}) of null; het voorbeeld laat hem los zonder te stoppen. */
  PV.handoff = function (ch) {
    if (!pv.engine || !pv.engine.started || PV.ch !== ch) return null;
    var out = { engine: pv.engine, video: pv.video, url: pv.url };
    ST.grab(pv.video, ch);
    clearTimers();
    pv.gen++;
    pv.engine = pv.video = pv.url = null;
    pv.leased = false; // de speler meldt de stream zelf aan (zelfde apparaat: hij neemt hem over)
    if (pv.holder) ['playing', 'buffering', 'tap'].forEach(function (c) { pv.holder.classList.remove(c); });
    PV.ch = null;
    return out;
  };
  /** Gewone speler met dezelfde stream (als die al speelt), anders gewoon starten. */
  PV.openPlayer = function (ch, list, fullscreen) {
    var adopt = PV.handoff(ch);
    if (!adopt) PV.stop(false);
    pv.handing = true;
    list = list || [ch];
    var idx = 0;
    for (var i = 0; i < list.length; i++) if (list[i].id === ch.id) { idx = i; break; }
    try { B.player.open(B.player.channelItem(ch), { channels: list, index: idx, adopt: adopt, fullscreen: !!fullscreen }); }
    finally { pv.handing = false; }
  };
  B.on('playerOpened', function () { if (!pv.handing) PV.stop(false); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && (pv.engine || pv.timer)) { var hl = pv.holder; PV.stop(true); pv.holder = hl; } });
  window.addEventListener('pagehide', function () { if (pv.leased && !B.player.current) A.streamStopBeacon(); });

  // MARK: herinneringen (state-section `reminders`, gedeeld met de apps)

  var RM = B.reminders = {};
  var remData = B.store.get('reminders', null);   // laatste section-data
  function remList(d) { return (d && (d.items || d.reminders || d.list)) || []; }
  function lower(v) { return String(v == null ? '' : v).toLowerCase(); }
  function remProfile(r) {
    if (r.profileID) return lower(r.profileID);
    var m = /^p:([^:]+):/.exec(String(r.id || ''));
    if (m) return lower(m[1]);
    var main = D.mainProfile();
    return main ? lower(main.id) : '';
  }
  function remId(ch, p) {
    var base = ch.id + '-' + Math.floor(p.start / 1000);
    var prof = B.app.profile;
    return prof && !D.isMain(prof) ? 'p:' + lower(prof.id) + ':' + base : base;
  }
  /** Herinnering van het actieve profiel voor dit programma? */
  RM.has = function (ch, p) {
    var prof = B.app.profile;
    if (!prof || !remData) return false;
    var id = remId(ch, p), me = lower(prof.id), st = Math.floor(p.start / 1000);
    return remList(remData).some(function (r) {
      if (!r || remProfile(r) !== me) return false;
      if (r.id === id) return true;
      return String(r.channelID) === String(ch.id) && Math.floor((B.parseISO(r.start) || 0) / 1000) === st;
    });
  };
  /** Aan/uit: eerst de server lezen, dan de hele lijst terugzetten (nieuwste wint, zoals op Android). */
  RM.toggle = function (ch, p) {
    var prof = B.app.profile, src = srcOf(ch);
    if (!prof) return Promise.resolve(null);
    var on = !RM.has(ch, p), id = remId(ch, p), me = lower(prof.id), st = Math.floor(p.start / 1000);
    return A.getState(['reminders']).then(function (all) {
      var sec = all && all.reminders && all.reminders.data;
      var d = B.copy(sec && typeof sec === 'object' ? sec : (remData || {})) || {};
      var list = remList(d).filter(function (r) {
        if (!r) return false;
        var same = r.id === id || (remProfile(r) === me && String(r.channelID) === String(ch.id) && Math.floor((B.parseISO(r.start) || 0) / 1000) === st);
        if (same && !on) { d.removed = d.removed || {}; d.removed[r.id] = B.iso(); }
        return !same;
      });
      if (on) {
        var it = { id: id, playlistID: src ? src.id : '', channelID: String(ch.id), channelName: B.chanName(ch.name), title: B.showName(p.title || ''), start: new Date(p.start).toISOString() };
        if (!D.isMain(prof)) it.profileID = me;
        list.push(it);
        if (d.removed) delete d.removed[id];
      }
      delete d.reminders; delete d.list;
      d.items = list;
      d.updatedAt = B.iso();
      return A.putState('reminders', d).then(function (r) {
        if (r == null) return null;
        remData = d; B.store.set('reminders', d); B.emit('reminders');
        return on;
      });
    });
  };
  /** Build 172 (Sport, web/js/sport.js): huidige section-data en een nieuwe versie na eigen schrijven. */
  RM.data = function () { return remData; };
  RM.replace = function (d) { remData = d; B.store.set('reminders', d); B.emit('reminders'); };
  RM.profileOf = remProfile;
  B.on('state', function (all) {
    if (!all || !B.has(all, 'reminders')) return;
    var d = all.reminders && all.reminders.data;
    if (d && typeof d === 'object') { remData = d; B.store.set('reminders', d); B.emit('reminders'); }
  });
  B.on('wipe', function () { remData = null; B.store.del('reminders'); });

  // MARK: programmablad (kijken, terugkijken, herinnering)

  S.programSheet = function (ch, p, list) {
    // build 231: een programma van de BingrTV-zender is een video: kiezen = die cover tonen en die video afspelen
    if (ch && ch._btvGuide && p && p._btvItem && B.b226ui && B.b226ui.playProgram(ch, p, list)) return null;
    var now = Date.now(), state = G.state(p, now), cu = Lib.canCatchup(ch, p);
    var body = h('div.gd-sheet');
    body.appendChild(h('div.gd-sh-head', [h('div.gd-logo', [U.img(ch.logo, 'logo', B.chanName(ch.name))]),
      h('div', [h('div.gd-sh-ch', B.chanName(ch.name)), h('div.muted.small', dayText(p.start) + ' · ' + B.fmtTime(p.start) + ' – ' + B.fmtTime(p.end))])]));
    if (state === 'now') body.appendChild(h('div.card-progress.inline', [h('div', { style: { width: pct(p, now) } })]));
    if (p.description) body.appendChild(h('p.gd-sh-desc', p.description));
    var btns = h('div.gd-sh-btns');
    var dlg = null;
    function done(fn) { return function () { if (dlg) dlg.close(); fn(); }; }
    if (state === 'now') {
      btns.appendChild(U.button(L('Watch live'), done(function () { PV.openPlayer(ch, list); }), { primary: true, icon: 'play' }));
      if (cu) btns.appendChild(U.button(L('From the start'), done(function () { PV.stop(false); B.player.playCatchup(ch, p, list); }), { icon: 'replay' }));
    } else if (state === 'past' && cu) {
      btns.appendChild(U.button(L('Watch from the start'), done(function () { PV.stop(false); B.player.playCatchup(ch, p, list); }), { primary: true, icon: 'replay' }));
    } else if (state === 'next') {
      var on = RM.has(ch, p);
      var rb = U.button(on ? L('Remove reminder') : L('Remind me'), function () {
        rb.disabled = true;
        RM.toggle(ch, p).then(function (r) {
          rb.disabled = false;
          if (r == null) { U.toast(L('Something went wrong. Please try again.')); return; }
          U.toast(r ? L('Reminder set') : L('Reminder removed'));
          if (dlg) dlg.close();
        }, function () { rb.disabled = false; U.toast(L('Something went wrong. Please try again.')); });
      }, { primary: true, icon: 'bell' });
      btns.appendChild(rb);
    }
    body.appendChild(btns);
    dlg = U.modal({ title: B.showName(p.title || ''), body: body, cls: 'sheet-dlg.gd-sheet-dlg' });
    return dlg;
  };

  function dayText(ms) {
    var off = Math.round((G.dayStart(ms) - G.dayStart(Date.now())) / 86400000);
    var k = G.dayKey(off);
    if (k) return L(k === 'yesterday' ? 'Yesterday' : k === 'today' ? 'Today' : 'Tomorrow');
    return B.fmtDate(ms, { weekday: 'short', day: 'numeric', month: 'short' }, B.lang === 'nl' ? 'nl-NL' : B.locale());
  }
  /** Build 197: tekst van een dagknop: Gisteren/Vandaag/Morgen alleen als woord, anders weekdag + datum op één regel ("ma 23 nov."). */
  function chipText(offset, ms) {
    var c = G.dayChip(offset);
    if (c.key) return L(c.key === 'yesterday' ? 'Yesterday' : c.key === 'today' ? 'Today' : 'Tomorrow');
    var loc = B.lang === 'nl' ? 'nl-NL' : B.locale();
    return B.fmtDate(ms, { weekday: 'short' }, loc) + ' ' + B.fmtDate(ms, { day: 'numeric', month: 'short' }, loc);
  }
  function dayLong(ms) {
    return B.fmtDate(ms, { weekday: 'long', day: 'numeric', month: 'long' }, B.lang === 'nl' ? 'nl-NL' : B.locale());
  }

  // MARK: zenders (zelfde keuzes als Live TV)

  function groups() {
    return G.categoryEntries({
      favorites: B.xs.listTiles('favorites', 'channel').length > 0,
      recent: B.xs.listTiles('recentChannels', 'channel').length > 0,
      // build 194: ingebouwde categorie Terugkijken (zenders met terugkijken, alle servers)
      catchup: !!B.b194.show(catchupList()),
      // build 226: BingrTV (alleen met een server, niet in kinderprofielen, uit te zetten in Instellingen)
      bingrtv: btvList().length > 0,
      labels: { fav: L('Favorites'), recent: L('Recent'), all: L('All channels'), catchup: catchupLabel(), bingrtv: L('BingrTV') },
      collections: D.collectionsFor(B.app.profile.id).filter(function (c) { return S.collectionChannels(c).length; }).map(function (c) { return { key: 'collection:' + c.id, label: c.name }; }),
      groups: Lib.lib.channelGroups
    });
  }
  /** build 194: zenders met terugkijken van de actieve en de andere geladen servers (zonder dubbele). */
  function catchupList() {
    var lists = [Lib.lib.channels || []];
    (B.xs.libs(null) || []).forEach(function (v) { if (v && v !== Lib.lib) lists.push(v.channels || []); });
    return B.b194.channels(lists, B.xs.chanKey);
  }
  /** build 226: de kanalen van BingrTV (leeg als het uit staat, in een kinderprofiel of zonder server). */
  function btvList() { return B.b226ui ? B.b226ui.channels() : []; }
  function catchupLabel() { return B.lang === 'nl' ? 'Terugkijken' : L('Catch-up'); }
  /** build 227: in elke andere categorie staat de eerste BingrTV-zender vastgepind bovenaan. */
  function channelsFor(key) {
    if (key === B.b226.KEY) return btvList();
    return B.b226ui ? B.b226ui.pin(channelsForBase(key)) : channelsForBase(key);
  }
  function channelsForBase(key) {
    if (key === B.b194.KEY) return catchupList();
    if (key === '@fav') return B.xs.listTiles('favorites', 'channel').map(function (x) { return x.item; });
    if (key === '@recent') return B.xs.listTiles('recentChannels', 'channel').map(function (x) { return x.item; });
    if (!key || key === '*') return Lib.lib.channels;
    if (key.indexOf('collection:') === 0) { var c = D.collectionById(B.app.profile.id, key.slice(11)); return c ? S.collectionChannels(c) : []; }
    return Lib.byGroup('channel')[key] || [];
  }

  /** Logo op een donker vlak met een dunne rand; geen logo = de opgeschoonde zendernaam. */
  function logoBox(ch, cls) { return h('div.gd-logo' + (cls ? '.' + cls : ''), [U.img(ch.logo, 'logo', B.chanName(ch.name))]); }

  // MARK: pagina

  S.navOwner.guide = 'live';
  S.pages.guide = function (r) {
    var el = h('div.page.guide');
    var pg = { el: el, title: L('TV guide') };
    var group = G.groupKey(r.parts[1] || B.store.get('liveGroup', null) || '*');
    var channels = [], sel = null, dayOff = 0, days = [];
    var phone = U.isPhone();
    var heroEl = null, mediaEl = null, colsEl = null, railEl = null, listEl = null, nowStrip = null, pillsEl = null;
    var cols = [], colIO = null, colsShown = 0;
    var offs = [];

    function day() { for (var i = 0; i < days.length; i++) if (days[i].offset === dayOff) return days[i]; return days[0]; }
    // build 177: op volgorde en zonder dubbelen (B.b177.clean, gelijk aan Apple en Android)
    // build 178: plus de programma's van vroeger uit het archief van de server (get_simple_data_table, met has_archive)
    var arch = {}, archBusy = {};
    function progsOf(ch) {
      var d = day(), base = Lib.programsBetween(ch, d.start, d.end), a = arch[chKey(ch)];
      if (a && a.length) base = B.b178.merge(base, a.filter(function (p) { return p.end > d.start && p.start < d.end; }));
      return B.b177.clean(base);
    }
    /** Build 178: het archief van deze zender ophalen (eenmalig per bezoek) en de regels daarna opnieuw tekenen */
    function loadArchive(ch, box, scroll) {
      var k = chKey(ch), d = day();
      if (!(Lib.catchupChannel(ch).catchupDays > 0) || !d || d.offset > 0 || arch[k] || archBusy[k]) return;
      archBusy[k] = true;
      Lib.archiveEPG(ch).then(function (list) {
        arch[k] = list || [];
        if (list && list.length && box && box.isConnected) fillRows(box, ch, scroll);
      });
    }
    function selKey() { return 'guideChannel.' + lower(B.app.profile.id); }

    function render() {
      closeMenu(false);
      PV.stop(true);
      if (colIO) { colIO.disconnect(); colIO = null; }
      U.clear(el);
      phone = U.isPhone();
      el.classList.toggle('phone', phone);
      if (!Lib.lib || !Lib.lib.channels.length) {
        el.appendChild(h('div.page-head', [h('h1', L('TV guide'))]));
        el.appendChild((S.stateBox && S.stateBox()) || h('div.state', [U.icon('tv', 'state-ic'), h('p.muted', L('No channels'))]));
        return;
      }
      var gl = groups();
      if (!gl.some(function (g) { return g.key === group; })) group = '*';
      channels = channelsFor(group);
      if (!channels.length) { group = '*'; channels = channelsFor('*'); }
      var want = B.store.get(selKey(), null);
      sel = null;
      if (want) for (var i = 0; i < channels.length; i++) if (chKey(channels[i]) === want) { sel = channels[i]; break; }
      if (!sel) sel = channels[0];
      // build 166: alleen dagen met gids-info (steekproef: de gekozen zender en de eerste 50); vandaag altijd
      var sample = G.daySample(channels, sel);
      // build 178: terug tot de terugkijktermijn van de zenders (hooguit 14 dagen, ook zonder gids: die komt uit het
      // archief), vooruit de dagen met gids (hooguit 7)
      var nowMs = Date.now(), maxCu = 0, fut = [];
      channels.forEach(function (c) { var cc = c && Lib.catchupChannel(c); if (cc && cc.catchupDays > maxCu) maxCu = cc.catchupDays; });
      for (var fo = 1; fo <= B.b178.MAX_AHEAD; fo++) {
        var fs = G.dayStart(nowMs, fo), fe = G.dayStart(nowMs, fo + 1);
        if (sample.some(function (c) { return Lib.programsBetween(c, fs, fe).length > 0; })) fut.push(fo);
      }
      days = B.b178.dayOffsets(maxCu, fut).map(function (o) { return { offset: o, start: G.dayStart(nowMs, o), end: G.dayStart(nowMs, o + 1) }; });
      if (!days.some(function (d) { return d.offset === dayOff; })) dayOff = 0;
      // build 197: kopregel = ronde menuknop (categorie, weergave) en ronde zoekknop; daarnaast de dagenrij
      var menuBtn = U.button('', function () { openMenu(menuBtn); }, { icon: 'sliders', cls: 'icon-only gd-ib gd-menubtn', title: L('Menu') });
      menuBtn.setAttribute('aria-haspopup', 'dialog');
      menuBtn.setAttribute('aria-expanded', 'false');
      var searchBtn = U.button('', openSearch, { icon: 'search', cls: 'icon-only gd-ib', title: L('Search the TV guide') });
      pillsEl = h('div.gd-days', { role: 'tablist', 'aria-label': L('Choose a day') });
      drawPills();
      el.appendChild(h('div.gd-top', [h('h1.gd-sr', L('TV guide')), h('div.gd-top-r', [menuBtn, searchBtn]), h('span.gd-sep', { 'aria-hidden': 'true' }), pillsEl]));
      if (phone) buildPhone(); else buildWide();
    }

    // MARK: menu (categorie, weergave) als popover
    var popEl = null, popBtn = null, popOff = null;
    function closeMenu(focusBtn) {
      if (!popEl) return;
      if (popOff) { popOff(); popOff = null; }
      popEl.remove(); popEl = null;
      if (popBtn) { popBtn.setAttribute('aria-expanded', 'false'); if (focusBtn) { try { popBtn.focus(); } catch (e) { /* stil */ } } }
    }
    function openMenu(btn) {
      if (popEl) { closeMenu(true); return; }
      popBtn = btn;
      btn.setAttribute('aria-expanded', 'true');
      popEl = h('div.gd-pop', { role: 'dialog', 'aria-label': L('Menu') });
      var anchor = btn.parentNode.parentNode;
      anchor.classList.add('gd-anchor');
      anchor.appendChild(popEl);
      var cur = groups().filter(function (g) { return g.key === group; })[0] || { label: L('All channels') };
      function items() { return Array.prototype.slice.call(popEl.querySelectorAll('button')); }
      function focusFirst(on) { var b = on ? popEl.querySelector('.on') : null; (b || items()[0] || popEl).focus(); }
      function main() {
        U.clear(popEl);
        popEl.setAttribute('data-view', 'main');
        popEl.appendChild(h('div.gd-pop-h', L('Channels')));
        var catRow = h('button.gd-pop-row.gd-pop-cat', { type: 'button' }, [U.icon('tv', 'gd-pop-ic'), h('span.gd-pop-t', cur.label), h('span.gd-pop-n', String(channelsFor(group).length)), U.icon('chevron', 'gd-pop-chev')]);
        catRow.addEventListener('click', function () { sub(); });
        popEl.appendChild(catRow);
        popEl.appendChild(h('div.gd-pop-h', L('Layout')));
        var seg = h('div.gd-seg', { role: 'group', 'aria-label': L('Layout') });
        var gridB = h('button.gd-seg-b.on', { type: 'button', 'aria-pressed': 'true' }, [U.icon('grid'), h('span', L('Grid'))]);
        var listB = h('button.gd-seg-b', { type: 'button', 'aria-pressed': 'false' }, [U.icon('list'), h('span', L('List'))]);
        gridB.addEventListener('click', function () { closeMenu(true); });
        listB.addEventListener('click', function () { closeMenu(false); R.go(G.liveLink(group, 'list').slice(1)); });
        seg.appendChild(gridB); seg.appendChild(listB);
        popEl.appendChild(seg);
        focusFirst(false);
      }
      function sub() {
        U.clear(popEl);
        popEl.setAttribute('data-view', 'sub');
        var back = h('button.gd-pop-back', { type: 'button' }, [U.icon('back'), h('span', L('Back'))]);
        back.addEventListener('click', function () { main(); var c = popEl.querySelector('.gd-pop-cat'); if (c) c.focus(); });
        popEl.appendChild(back);
        var list = h('div.gd-pop-list', { role: 'listbox', 'aria-label': L('Categories') });
        groups().forEach(function (g) {
          var on = g.key === group;
          var b = h('button.gd-pop-row' + (on ? '.on' : ''), { type: 'button', role: 'option', 'aria-selected': on ? 'true' : 'false' }, [g.logo && B.b226ui ? B.b226ui.logoImg('pop') : h('span.gd-pop-t', g.label), h('span.gd-pop-n', String(channelsFor(g.key).length)), on ? U.icon('check', 'gd-pop-ic') : null]);
          b.addEventListener('click', function () { closeMenu(false); if (g.key === group) return; group = g.key; B.store.set('liveGroup', group); render(); });
          list.appendChild(b);
        });
        popEl.appendChild(list);
        focusFirst(true);
        var on = list.querySelector('.on');
        if (on) setTimeout(function () { list.scrollTop = Math.max(0, on.offsetTop - list.offsetTop - 60); }, 0);
      }
      main();
      function onKey(e) {
        if (!popEl) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(true); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          var it = items(), i = it.indexOf(document.activeElement);
          if (!it.length) return;
          e.preventDefault();
          i = e.key === 'ArrowDown' ? (i + 1) % it.length : (i <= 0 ? it.length - 1 : i - 1);
          it[i].focus();
        } else if (e.key === 'Tab') {
          var it2 = items(); if (!it2.length) return;
          var f = it2[0], l = it2[it2.length - 1];
          if (e.shiftKey && document.activeElement === f) { e.preventDefault(); l.focus(); }
          else if (!e.shiftKey && document.activeElement === l) { e.preventDefault(); f.focus(); }
        }
      }
      function onDown(e) { if (popEl && !popEl.contains(e.target) && !btn.contains(e.target)) closeMenu(false); }
      document.addEventListener('keydown', onKey, true);
      document.addEventListener('pointerdown', onDown, true);
      popOff = function () { document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true); };
    }

    // MARK: dagen
    function drawPills() {
      if (!pillsEl) return;
      U.clear(pillsEl);
      days.forEach(function (d) {
        var c = G.dayChip(d.offset), on = d.offset === dayOff;
        var b = h('button.gd-day' + (on ? '.on' : '') + (c.past ? '.past' : ''), { type: 'button', role: 'tab', 'aria-selected': on ? 'true' : 'false' }, chipText(d.offset, d.start + 3600000));
        b.setAttribute('aria-label', dayLong(d.start + 3600000));
        b.addEventListener('click', function () { setDay(d.offset); });
        pillsEl.appendChild(b);
      });
      var on = pillsEl.querySelector('.on');
      if (on) setTimeout(function () { try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) { /* stil */ } }, 0);
    }
    function setDay(o) {
      dayOff = o;
      drawPills();
      if (phone) drawList(true); else drawCols(true);
    }
    // MARK: live vak (beide indelingen)
    function mediaBox(cls) {
      var box = h('div.gd-pv' + (cls ? '.' + cls : ''));
      var still = h('div.gd-pv-still');
      var tapB = h('button.gd-pv-tap', { type: 'button' }, [U.icon('play'), h('span', L('Tap to watch live'))]);
      tapB.addEventListener('click', function (e) { e.stopPropagation(); PV.show(box, sel, true); });
      var badge = h('div.gd-pv-badge', [h('div.gd-logo.tiny', [U.img(sel.logo, 'logo', B.chanName(sel.name))]), h('span.gd-live', L('LIVE'))]);
      var chip = h('span.gd-pv-chip', L('Live picture · muted'));
      var muteB = U.button('', function () { PV.setMuted(!PV.muted()); drawMute(); }, { icon: 'mute', cls: 'gd-pv-btn gd-pv-mute' });
      var fullB = U.button('', function () { PV.openPlayer(sel, channels, true); }, { icon: 'full', cls: 'gd-pv-btn gd-pv-full', title: L('Full screen') });
      function drawMute() {
        U.clear(muteB); muteB.appendChild(U.icon(PV.muted() ? 'mute' : 'volume'));
        var t = PV.muted() ? L('Sound on') : L('Sound off');
        muteB.title = t; muteB.setAttribute('aria-label', t);
        chip.style.display = PV.muted() ? '' : 'none';
      }
      drawMute();
      box.appendChild(still);
      box.appendChild(h('div.gd-pv-spin', [U.spinner()]));
      box.appendChild(badge); box.appendChild(chip); box.appendChild(tapB);
      box.appendChild(h('div.gd-pv-btns', [muteB, fullB]));
      box.setAttribute('role', 'button');
      box.setAttribute('tabindex', '0');
      box.setAttribute('aria-label', L('Watch %@', B.chanName(sel.name)));
      box.addEventListener('click', function () { if (box.classList.contains('tap')) { PV.show(box, sel, true); return; } PV.openPlayer(sel, channels, phone); });
      box.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); PV.openPlayer(sel, channels, true); } });
      box._still = still;
      return box;
    }
    function drawStill(box, ch) {
      var still = box._still;
      U.clear(still);
      // build 229: BingrTV: het beeldvak toont de cover van de video (16:9, cover-fit)
      if (ch._btv && ch.cover) { still.appendChild(U.img(ch.cover, 'gd-pv-img', ch.programTitle || '')); return; }
      still.appendChild(h('div.gd-pv-logo', [logoBox(ch, 'big')]));
      ST.get(ch).then(function (d) {
        if (!d || box._ch !== ch) return;
        U.clear(still);
        still.appendChild(h('img.gd-pv-img', { src: d, alt: '' }));
      });
    }
    function startPreview() {
      if (!mediaEl || !sel) return;
      mediaEl._ch = sel;
      drawStill(mediaEl, sel);
      PV.show(mediaEl, sel, false);
    }
    function pick(ch) {
      if (sel === ch) return;
      sel = ch;
      B.store.set(selKey(), chKey(ch));
      if (phone) { rebuildPhoneTop(); drawRailSel(); drawList(true); }
      else { drawHero(); drawColSel(); }
    }

    // MARK: breed (iPad, Mac, web)
    function buildWide() {
      heroEl = h('section.gd-hero');
      el.appendChild(heroEl);
      colsEl = h('div.gd-cols', { role: 'list' });
      el.appendChild(colsEl);
      drawHero();
      drawCols(true);
    }
    function drawHero() {
      if (!heroEl) return;
      U.clear(heroEl);
      mediaEl = mediaBox();
      var info = h('div.gd-hero-info');
      heroEl.appendChild(mediaEl);
      heroEl.appendChild(info);
      fillHeroInfo(info);
      heroEl._info = info;
      startPreview();
    }
    function fillHeroInfo(info) {
      U.clear(info);
      var now = Date.now(), nn = Lib.nowNext(sel);
      info.appendChild(h('div.gd-hero-ch', L('%@ · now', B.chanName(sel.name))));
      if (nn.now) {
        info.appendChild(h('div.gd-hero-title', B.showName(nn.now.title)));
        var meta = B.fmtTime(nn.now.start) + ' – ' + B.fmtTime(nn.now.end) + ' · ' + L('%d min left', G.minutesLeft(nn.now, now)) + (nn.next ? ' · ' + L('Next: %@', B.showName(nn.next.title)) : '');
        info.appendChild(h('div.gd-hero-meta', meta));
        info.appendChild(h('div.card-progress.inline.gd-hero-prog', [h('div', { style: { width: pct(nn.now, now) } })]));
      } else info.appendChild(h('div.gd-hero-title', L('No TV guide for this channel')));
      var btns = h('div.gd-hero-btns', [U.button(L('Watch live'), function () { PV.openPlayer(sel, channels, false); }, { primary: true, icon: 'play' })]);
      if (nn.now && Lib.canCatchup(sel, nn.now)) {
        var p0 = nn.now;
        btns.appendChild(U.button(L('From the start'), function () { PV.stop(false); B.player.playCatchup(sel, p0, channels); }, { icon: 'replay' }));
      }
      info.appendChild(btns);
    }
    function drawCols(reset) {
      if (!colsEl) return;
      var x = colsEl.scrollLeft;
      if (colIO) { colIO.disconnect(); colIO = null; }
      U.clear(colsEl);
      cols = []; colsShown = 0;
      var sentinel = h('div.gd-col-more');
      colsEl.appendChild(sentinel);
      function more() {
        var end = Math.min(channels.length, colsShown + 12);
        for (; colsShown < end; colsShown++) { var c = column(channels[colsShown]); cols.push(c); colsEl.insertBefore(c, sentinel); }
        if (colsShown >= channels.length && colIO) { colIO.disconnect(); sentinel.remove(); }
      }
      more();
      // de gekozen zender staat verder: tot daar opbouwen
      var si = channels.indexOf(sel);
      while (si >= colsShown && colsShown < channels.length) more();
      if (colsShown < channels.length && window.IntersectionObserver) {
        colIO = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) more(); }, { root: colsEl, rootMargin: '0px 900px 0px 0px' });
        colIO.observe(sentinel);
      } else while (colsShown < channels.length) more();
      if (!reset) colsEl.scrollLeft = x;
      else {
        var on = colsEl.querySelector('.gd-col.on');
        if (on && si > 2) colsEl.scrollLeft = Math.max(0, on.offsetLeft - colsEl.offsetLeft - 40);
      }
    }
    function column(ch) {
      var col = h('div.gd-col' + (ch === sel ? '.on' : ''), { role: 'listitem' });
      var head = h('button.gd-col-head', { type: 'button', 'aria-label': B.chanName(ch.name), 'aria-pressed': ch === sel ? 'true' : 'false' }, [logoBox(ch), h('span.gd-col-name', B.chanName(ch.name))]);
      head.addEventListener('click', function () { pick(ch); });
      var body = h('div.gd-col-list');
      col.appendChild(head); col.appendChild(body);
      col._ch = ch; col._body = body;
      fillRows(body, ch, true);
      return col;
    }
    function drawColSel() {
      cols.forEach(function (c) {
        var on = c._ch === sel;
        c.classList.toggle('on', on);
        var hd = c.querySelector('.gd-col-head');
        if (hd) hd.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    /**
     * Programmategel van het lopende programma (build 197): afbeelding 16:9 met klein zenderlogo, "Nu"-chip en voortgangsbalk,
     * daaronder tijd en titel. Zonder afbeelding: het zenderlogo op een donkere tegel in een tint van de zender.
     */
    function tile(ch, p, now) {
      var img = G.programImage(p);
      // build 198: heeft de gids geen afbeelding, dan die uit TMDB als ze al bekend is (zie build198.js)
      var own = !!img, A198 = B.b198;
      if (!img && A198) img = A198.cached(p.title || '');
      var art = h('div.gd-tile-art' + (img ? '' : '.noimg'));
      art.style.background = G.tileGradient(B.chanName(ch.name));
      /** Afbeelding op de tegel zetten (laden mislukt = zelfde als geen afbeelding). */
      function putImage(url, atStart) {
        var im = U.img(url, 'gd-tile-img', '');
        var lg = h('div.gd-tile-logo', [U.img(ch.logo, 'logo', '')]);
        var first = art.firstChild;
        if (atStart && first) { art.insertBefore(im, first); art.insertBefore(lg, first); } else { art.appendChild(im); art.appendChild(lg); }
        var obs = new MutationObserver(function () {
          if (im.classList.contains('noimg')) { art.classList.add('noimg'); art.insertBefore(logoBox(ch, 'tilebig'), art.firstChild); if (lg.parentNode) lg.parentNode.removeChild(lg); obs.disconnect(); }
        });
        obs.observe(im, { attributes: true, attributeFilter: ['class'] });
      }
      if (img) putImage(img, false); else art.appendChild(logoBox(ch, 'tilebig'));
      art.appendChild(h('span.gd-nu', [h('i'), L('Now')]));
      art.appendChild(h('div.card-progress.inline.gd-tile-prog', [h('div', { style: { width: pct(p, now) } })]));
      var btn = h('button.gd-tile', { type: 'button', 'aria-current': 'true', 'aria-label': L('Now') + ' ' + B.fmtTime(p.start) + ' ' + B.showName(p.title || '') }, [
        art,
        h('span.gd-tile-meta', [h('span.gd-t.now', B.fmtTime(p.start)), h('span.gd-ti', B.showName(p.title || ''))])
      ]);
      // build 198: alleen als de tegel in beeld is om de afbeelding vragen (begrensd, gecachet, elke minuut opnieuw door minute())
      if (!own && !img && A198 && A198.key(p.title || '')) {
        var ask = function () {
          A198.request(p.title || '', function (url) {
            if (!art.isConnected || !art.classList.contains('noimg') || art.querySelector('.gd-tile-img')) return;
            var lb = art.querySelector('.gd-logo');
            if (lb && lb.parentNode) lb.parentNode.removeChild(lb);
            art.classList.remove('noimg');
            putImage(url, true);
          });
        };
        if (window.IntersectionObserver) {
          var io = new IntersectionObserver(function (es) {
            if (es.some(function (e) { return e.isIntersecting; })) { ask(); io.disconnect(); }
          }, { rootMargin: '120px' });
          io.observe(btn);
        } else ask();
      }
      return btn;
    }
    /** Programmaregels: tijd + titel met haarlijn; het lopende programma als tegel; voorbij gedimd met terugkijk-icoon; bel. */
    function fillRows(box, ch, scroll) {
      var y = box.scrollTop;
      U.clear(box);
      var progs = progsOf(ch), now = Date.now();
      if (!progs.length) { box.appendChild(h('div.gd-empty.muted.small', L('No TV guide for this channel'))); loadArchive(ch, box, scroll); return; }
      var cur = null;
      progs.forEach(function (p) {
        var st = G.state(p, now);
        var row;
        if (st === 'now') row = tile(ch, p, now);
        else {
          row = h('button.gd-row.' + st, { type: 'button' }, [
            h('span.gd-t', B.fmtTime(p.start)),
            h('span.gd-ti', B.showName(p.title || '')),
            st === 'past' && Lib.canCatchup(ch, p) ? U.icon('replay', 'gd-ic') : null,
            st === 'next' && RM.has(ch, p) ? U.icon('bell', 'gd-ic') : null
          ]);
          row.setAttribute('aria-label', B.fmtTime(p.start) + ' ' + B.showName(p.title || '') + (st === 'past' && Lib.canCatchup(ch, p) ? ', ' + L('Watch from the start') : '') + (st === 'next' && RM.has(ch, p) ? ', ' + L('Reminder set') : ''));
        }
        // build 178: terug te kijken = meteen afspelen vanaf het begin (zoals NLZIET), anders het programmablad
        row.addEventListener('click', function () {
          if (G.state(p, Date.now()) === 'past' && Lib.canCatchup(ch, p)) { PV.stop(false); B.player.playCatchup(ch, p, channels); return; }
          S.programSheet(ch, p, channels);
        });
        if (st === 'now' || (!cur && st === 'next')) cur = cur || row;
        box.appendChild(row);
      });
      // build 197: een vlak boven het lopende programma beginnen, zodat de tegel zichtbaar is
      if (scroll && dayOff === 0 && cur) setTimeout(function () { box.scrollTop = Math.max(0, cur.offsetTop - box.offsetTop - (cur.classList.contains('gd-tile') ? 36 : 44)); }, 0);
      else if (!scroll) box.scrollTop = y;
      loadArchive(ch, box, scroll);   // build 178
    }

    // MARK: smal (telefoon)
    var phTop = null;
    function buildPhone() {
      phTop = h('div.gd-ph-top');
      el.appendChild(phTop);
      var cols2 = h('div.gd-ph-cols');
      railEl = h('div.gd-rail', { role: 'listbox', 'aria-label': L('Channels') });
      var right = h('div.gd-ph-right');
      listEl = h('div.gd-ph-list');
      right.appendChild(listEl);
      cols2.appendChild(railEl); cols2.appendChild(right);
      el.appendChild(cols2);
      rebuildPhoneTop();
      drawRail();
      drawList(true);
    }
    function rebuildPhoneTop() {
      if (!phTop) return;
      U.clear(phTop);
      mediaEl = mediaBox('phone');
      nowStrip = h('div.gd-now');
      phTop.appendChild(mediaEl);
      phTop.appendChild(nowStrip);
      drawNowStrip();
      startPreview();
    }
    function drawNowStrip() {
      if (!nowStrip) return;
      U.clear(nowStrip);
      var now = Date.now(), nn = Lib.nowNext(sel);
      nowStrip.appendChild(h('div.gd-now-title', nn.now ? B.showName(nn.now.title) : B.chanName(sel.name)));
      if (nn.now) nowStrip.appendChild(h('div.gd-now-row', [h('span.muted.small', B.fmtTime(nn.now.start) + ' – ' + B.fmtTime(nn.now.end)), h('div.card-progress.inline', [h('div', { style: { width: pct(nn.now, now) } })])]));
    }
    var railGrid = null;
    function drawRail() {
      if (railGrid && railGrid.destroy) railGrid.destroy();
      U.clear(railEl);
      railGrid = U.grid(channels, function (ch) {
        var b = h('button.gd-rail-it' + (ch === sel ? '.on' : ''), { type: 'button', role: 'option', 'aria-selected': ch === sel ? 'true' : 'false', 'aria-label': B.chanName(ch.name) }, [logoBox(ch, 'rail')]);
        b._ch = ch;
        b.addEventListener('click', function () { pick(ch); });
        return b;
      }, 'gd-rail-grid', Math.max(40, channels.indexOf(sel) + 10));
      railEl.appendChild(railGrid);
      setTimeout(function () { var on = railEl.querySelector('.on'); if (on) railEl.scrollTop = Math.max(0, on.offsetTop - railEl.offsetTop - 64); }, 0);
    }
    function drawRailSel() {
      if (!railEl) return;
      Array.prototype.forEach.call(railEl.querySelectorAll('.gd-rail-it'), function (b) { var on = b._ch === sel; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    }
    function drawList(scroll) { if (listEl && sel) fillRows(listEl, sel, scroll); }

    // MARK: zoeken (programma's van de zenders in beeld, gisteren t/m 7 dagen)
    function openSearch() {
      var input = h('input.gd-q', { type: 'search', placeholder: L('Search the TV guide'), 'aria-label': L('Search the TV guide'), autocomplete: 'off' });
      var res = h('div.gd-results');
      var body = h('div.gd-search', [input, res]);
      var dlg = U.modal({ title: L('Search the TV guide'), body: body, cls: 'sheet-dlg.gd-search-dlg' });
      // build 176: ook in de beschrijvingen (index op de achtergrond, gevonden woord gemarkeerd; B.b176ui.guideSearch)
      var run176 = B.debounce(function () {
        U.clear(res);
        var qv = input.value;
        if (!B.b176.words(qv).length) return;
        res.appendChild(h('p.muted.small', L('Searching…')));
        var from = Math.max(Date.now(), days[0].start), to = days[days.length - 1].end;
        B.b176ui.guideSearch(channels, qv, from, to).then(function (hits) {
          if (input.value !== qv) return;
          U.clear(res);
          if (!hits.length) { res.appendChild(h('p.muted', L('No programmes found'))); return; }
          var now = Date.now();
          hits.forEach(function (x) {
            var st = G.state(x.p, now);
            var b = h('button.gd-hit.' + st, { type: 'button' }, [logoBox(x.ch, 'tiny'), h('div.gd-hit-t', [B.b176ui.marked(B.showName(x.p.title || ''), x.words, 'div'),
              h('div.muted.small', B.chanName(x.ch.name) + ' · ' + dayText(x.p.start) + ' ' + B.fmtTime(x.p.start)),
              x.m.field === 'description' ? B.b176ui.descSnippet(x.p.description, x.words, x.m.at) : null])]);
            b.addEventListener('click', function () { dlg.close(); S.programSheet(x.ch, x.p, channels); });
            res.appendChild(b);
          });
        }, B.noop);
      }, B.b176 ? B.b176.SEARCH_DELAY : 250);
      if (B.b176ui && B.b176ui.guideSearch) { input.addEventListener('input', run176); setTimeout(function () { input.focus(); }, 40); return; }
      var run = B.debounce(function () {
        var q = B.fold(input.value.trim());
        U.clear(res);
        if (q.length < 2) return;
        var from = days[0].start, to = days[days.length - 1].end, hits = [];
        for (var i = 0; i < channels.length && hits.length < 80; i++) {
          var ch = channels[i], list = Lib.programsBetween(ch, from, to);
          for (var j = 0; j < list.length && hits.length < 80; j++) if (B.fold(list[j].title || '').indexOf(q) >= 0) hits.push([ch, list[j]]);
        }
        hits.sort(function (a, b) { return a[1].start - b[1].start; });
        if (!hits.length) { res.appendChild(h('p.muted', L('No programmes found'))); return; }
        var now = Date.now();
        hits.forEach(function (x) {
          var st = G.state(x[1], now);
          var b = h('button.gd-hit.' + st, { type: 'button' }, [logoBox(x[0], 'tiny'), h('div.gd-hit-t', [h('div', B.showName(x[1].title || '')),
            h('div.muted.small', B.chanName(x[0].name) + ' · ' + dayText(x[1].start) + ' ' + B.fmtTime(x[1].start))])]);
          b.addEventListener('click', function () { dlg.close(); S.programSheet(x[0], x[1], channels); });
          res.appendChild(b);
        });
      }, 220);
      input.addEventListener('input', run);
      setTimeout(function () { input.focus(); }, 40);
    }

    // MARK: bijwerken
    function minute() {
      if (document.hidden || B.player.current) return;
      if (phone) { drawNowStrip(); drawList(false); }
      else {
        if (heroEl && heroEl._info) fillHeroInfo(heroEl._info);
        cols.forEach(function (c) { fillRows(c._body, c._ch, false); });
      }
    }
    var tick = setInterval(minute, 60000);
    offs.push(B.on('reminders', function () { minute(); }));
    offs.push(B.on('playerClosed', function () { setTimeout(function () { if (!B.player.current && el.isConnected) { minute(); startPreview(); } }, 1500); }));
    function onVis() { if (!document.hidden && el.isConnected && !B.player.current && !PV.ch) startPreview(); }
    document.addEventListener('visibilitychange', onVis);
    var wasPhone = U.isPhone();
    var onResize = B.debounce(function () { if (U.isPhone() !== wasPhone) { wasPhone = U.isPhone(); render(); } }, 250);
    window.addEventListener('resize', onResize);

    pg.refresh = render;
    pg.onLoading = function () { if (el.querySelector('.state')) render(); };
    pg.onEpg = function () { minute(); };
    pg.onBingrTV = function () { render(); };
    pg.onData = function () { if (group === '@fav' || group === '@recent' || group === B.b194.KEY) { var fresh = channelsFor(group); if (fresh.length !== channels.length) render(); } };
    pg.onCollections = function () { render(); };
    pg.destroy = function () {
      clearInterval(tick);
      closeMenu(false);
      offs.forEach(function (f) { if (typeof f === 'function') f(); });
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', onResize);
      if (colIO) colIO.disconnect();
      if (railGrid && railGrid.destroy) railGrid.destroy();
      PV.stop(true);
    };
    render();
    return pg;
  };
})();
