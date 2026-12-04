/*
 * Build 208: bezette stream (limiet van de IPTV-provider) = automatisch dezelfde titel op een andere server van het account.
 *
 * - Vóór het openen van een nieuwe stream: de verbindingen van de provider (Xtream user_info.max_connections / active_cons,
 *   korte time-out, 15 s bewaard) controleren. Is de server bezet, dan zoeken we dezelfde zender, film of aflevering op de
 *   andere servers (Lib.backupChannels voor zenders, B.xs.alternatives voor films en series) en nemen de eerste met een
 *   vrije stream. Gelukt: geen keuzescherm, alleen een korte banner. Niets vrij: de melding "Alle streams bezet".
 * - Wat al speelt blijft doorspelen: de controle gebeurt vóór B.player.open de huidige speler afbreekt, en een mislukte
 *   poging pauzeert of stopt niets (er wordt alleen niet gestart). De eigen stream op dezelfde provider telt niet als bezet:
 *   die wordt door de nieuwe vervangen, dus die verbinding komt vrij.
 * - Als de stream toch niet start terwijl de provider vol zit (player.js, busyFail), zoekt B.b208.recover alsnog verder.
 * - De 403 stream_limit van het Bingr-account (melding "Too many people are watching") blijft zoals hij is: staat los hiervan.
 *
 * De pure logica (bezet?, volgende server, melding) staat bovenaan en wordt met node getest (tools/test/build208_test.js).
 */
(function () {
  'use strict';
  var B = window.B;
  var X = B.b208 = {};
  var L = function () { return B.L.apply(null, arguments); };

  X.TTL_MS = 15000;      // zolang geldt een opgehaalde stand van de provider
  X.TIMEOUT_MS = 4000;   // maximaal wachten op user_info
  X.BANNER_MS = 6000;
  X.RECENT_MS = 60000;   // een net gestopte of vervangen eigen stream telt zo lang niet mee (providers laten active_cons 30-60 s achterlopen)
  X.WATCH_TIMEOUT_MS = 3000;   // list_streams: korte time-out
  X.RECHECK_MS = 3000;   // vóór "Alle streams bezet": nog één verse controle na zo lang

  // MARK: pure logica

  /** Bezet = de provider meldt een limiet (max > 0) en alle verbindingen zijn in gebruik. own = 1 als de stream die hierdoor vervangen wordt op dezelfde provider speelt (die verbinding komt vrij). */
  X.isBusy = function (conn, own) {
    if (!conn) return false;
    var max = Number(conn.max) || 0, active = Number(conn.active) || 0;
    if (max <= 0) return false;
    return active - (Number(own) || 0) >= max;
  };

  /** Eigen verbindingen van dit apparaat op de provider: de huidige stream (ook bij pauze of laden) + een net gestopte of vervangen stream (recentAt, ms-tijdstip). */
  X.ownCount = function (currentSame, recentAt, now) {
    return (currentSame ? 1 : 0) + (recentAt && now - recentAt >= 0 && now - recentAt < X.RECENT_MS ? 1 : 0);
  };

  /** Volgende server uit servers [{id, key, name}] die niet in skip ({sleutel: true}) staat, anders null. */
  X.nextServer = function (servers, skip) {
    skip = skip || {};
    for (var i = 0; i < (servers || []).length; i++) {
      var s = servers[i];
      if (!skip[s.key || s.id]) return s;
    }
    return null;
  };

  /**
   * Zoekt op volgorde de eerste server met een vrije stream. env:
   *   servers: [{id, key, name}] (de bezette oorspronkelijke server eerst), knownBusy: {sleutel: true} (overslaan, als bezet getoond),
   *   candidate(server) -> belofte van het item op die server of null (niet beschikbaar),
   *   status(server, candidate) -> belofte van {max, active} of null (onbekend = niet bezet),
   *   own(server) -> true als de huidige stream op dezelfde provider speelt.
   * Uitkomst: {found: {server, candidate} | null, rows: [{id, name, state: 'busy' | 'unavailable'}]}.
   */
  X.run = function (env) {
    var rows = [], skip = {}, i = 0, list = env.servers || [];
    Object.keys(env.knownBusy || {}).forEach(function (k) { skip[k] = true; });
    function row(s, state, conn) {
      var r = { id: s.id, name: s.name, state: state };
      if (conn && Number(conn.max) > 0) { r.max = Number(conn.max); r.active = Number(conn.active) || 0; }
      rows.push(r);
    }
    function step() {
      if (i >= list.length) return Promise.resolve({ found: null, rows: rows });
      var s = list[i++], k = s.key || s.id;
      if (skip[k]) { row(s, 'busy'); return step(); }
      return Promise.resolve().then(function () { return env.candidate(s); }).then(function (c) { return c || null; }, function () { return null; }).then(function (c) {
        if (!c) { row(s, 'unavailable'); return step(); }
        return Promise.resolve().then(function () { return env.status(s, c); }).then(function (v) { return v || null; }, function () { return null; }).then(function (conn) {
          if (X.isBusy(conn, env.own ? env.own(s) : false)) { skip[k] = true; row(s, 'busy', conn); return step(); }
          return { found: { server: s, candidate: c }, rows: rows };
        });
      });
    }
    return step();
  };

  /** Tekst van de melding "Alle streams bezet": {title, text, rows: [{name, label, state}]}. */
  X.WATCH_FRESH_MS = 90000;   // last_ping ouder dan dit: stream telt bij Bingr niet meer mee, dus niet tonen

  /** Regels "<profiel> op <apparaat> kijkt <titel>" uit list_streams (parseStreams van account.js); eigen apparaat = "dit apparaat"; oude pings weggelaten. */
  X.watchLines = function (streams, now) {
    return (streams || []).filter(function (s) {
      return s && !(s.lastSeen && now - (s.lastSeen instanceof Date ? s.lastSeen.getTime() : Number(s.lastSeen)) > X.WATCH_FRESH_MS);
    }).map(function (s) {
      return L('%@ on %@ is watching %@', s.profileName || '?', s.current ? L('this device') : (s.deviceName || '?'), s.title || '?');
    });
  };

  X.notice = function (title, playing, rows, streams) {
    var watching = null;
    if (Array.isArray(streams)) {
      watching = X.watchLines(streams, Date.now());
      if (!watching.length) watching = [L('No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).')];
    }
    return {
      watching: watching,
      title: L('All streams busy'),
      text: playing ? L('There is no free stream on any of your servers for %@. What you are already watching keeps playing.', title)
        : L('There is no free stream on any of your servers for %@. Try again later.', title),
      rows: (rows || []).map(function (r) {
        var label = r.state === 'busy' ? (r.max > 0 ? L('busy %@/%@', r.active, r.max) : L('busy')) : L('not available');
        return { name: r.name, state: r.state, label: label };
      })
    };
  };

  /** Korte banner na een geslaagde omleiding. */
  X.banner = function (busyName, title, newName) { return L('%@ is busy. Bingr is now playing %@ via %@.', busyName, title, newName); };

  // MARK: bij de spelers en servers (alleen in de browser)

  var D = B.data, Lib = B.lib, P = B.providers, U = B.ui, h = U ? U.h : null;
  var reqGen = 0;

  function lower(s) { return String(s == null ? '' : s).toLowerCase(); }
  function srcOf(item) { return (item && (item._src || (item.channel && item.channel._src))) || (Lib && Lib.source) || null; }
  /** Gedeelde limiet: server + gebruiker van het provideraccount (Xtream), anders het server-id. */
  function keyOf(src) {
    if (!src) return '';
    return (P && P.providerLimit && P.providerLimit.keyOf(src)) || ('id:' + lower(src.id));
  }
  function titleOf(item) {
    if (!item) return '';
    if (item.type === 'live' || item.type === 'catchup') return B.chanName ? B.chanName(item.title) : item.title;
    var t = B.showName ? B.showName(item.title) : item.title;
    return item.type === 'episode' && item.subtitle ? t + ' · ' + item.subtitle : t;
  }
  function currentPlaying() { var c = B.player && B.player.current; return !!(c && c.playing && c.playing()); }
  /** Speelt de huidige stream op dezelfde provider als src? Dan wordt die door de nieuwe vervangen. */
  var recent = X.recent = {}, lastKey = null;
  function ownOn(src) {
    var c = B.player && B.player.current, k = keyOf(src), same = false;
    // ook bij pauze of laden: de verbinding bestaat dan nog
    try { same = !!(c && c.item && c.item() && keyOf(srcOf(c.item())) === k); } catch (e) { same = false; }
    return X.ownCount(same, recent[k], Date.now());
  }
  if (B.on) {
    B.on('playerOpened', function () {
      var c = B.player && B.player.current;
      try { lastKey = c && c.item && c.item() ? keyOf(srcOf(c.item())) : null; } catch (e) { lastKey = null; }
    });
    B.on('playerClosed', function () { if (lastKey) recent[lastKey] = Date.now(); lastKey = null; });
  }
  /** Voor deze stream controleren? Alleen Xtream (daar staat max_connections), live/film/aflevering, niet offline, niet al gecontroleerd. */
  X.applies = function (item, ctx) {
    if (!item || (ctx && ctx.b208Checked) || item.offline) return false;
    if (item.type !== 'live' && item.type !== 'movie' && item.type !== 'episode') return false;
    var s = srcOf(item);
    return !!s && s.kind === 'Xtream Codes';
  };

  function sameSrc(a, b) { return lower(a && a.id) === lower(b && b.id); }
  function otherSources(origin) {
    var all = B.xs && B.xs.orderedSources ? B.xs.orderedSources() : (D.sources || []).slice();
    var ok = D.supportedKinds || null;
    return all.filter(function (s) { return !sameSrc(s, origin) && keyOf(s) !== keyOf(origin) && (!ok || ok.indexOf(s.kind) >= 0); });
  }
  function nextCtx(ctx, busyKeys) {
    var c = {};
    Object.keys(ctx || {}).forEach(function (k) { c[k] = ctx[k]; });
    c.b208Checked = true; c.b208Busy = busyKeys; c.adopt = null;
    return c;
  }

  /** Dezelfde titel per server: function(server) -> belofte van {item, ctx} of null. */
  function finder(item, ctx, origin) {
    var originEntry = { item: item, ctx: ctx };
    if (item.type === 'live') {
      var hits = item.channel && Lib.backupChannels ? Lib.backupChannels(item.channel).catch(function () { return []; }) : Promise.resolve([]);
      return function (srv) {
        if (sameSrc(srv, origin)) return Promise.resolve(originEntry);
        return hits.then(function (list) {
          var hit = null;
          list.forEach(function (x) { if (!hit && sameSrc(x.source, srv)) hit = x; });
          if (!hit) return null;
          var ch = hit.channel;
          if (ch && ch.id != null && ch.name) {
            var full = {}; Object.keys(ch).forEach(function (k) { full[k] = ch[k]; }); full._src = srv;
            return { item: B.player.channelItem(full), ctx: ctx };
          }
          return Lib.resolveBackup(hit).then(function (u) {
            if (!u) return null;
            var stub = { id: 'b208:' + lower(srv.id) + ':' + hit.name, name: hit.name, group: '', streamURL: u, stalkerCmd: null, logo: (item.channel && item.channel.logo) || null, epgID: item.channel ? item.channel.epgID : null, _src: srv };
            return { item: B.player.channelItem(stub), ctx: ctx };
          });
        });
      };
    }
    if (item.type === 'movie') {
      var stub = { id: item.id, title: item.title, year: item.year, tmdb: item.tmdb, imdbID: item.imdbID, _src: item._src || null };
      var alts = [];
      try { alts = B.xs && B.xs.alternatives ? B.xs.alternatives('movie', stub) : []; } catch (e) { alts = []; }
      return function (srv) {
        if (sameSrc(srv, origin)) return Promise.resolve(originEntry);
        var a = null;
        alts.forEach(function (x) { if (!a && sameSrc(x.src, srv)) a = x; });
        if (!a) return Promise.resolve(null);
        var m = {}; Object.keys(a.item).forEach(function (k) { m[k] = a.item[k]; }); m._src = a.src;
        return Promise.resolve({ item: B.player.movieItem(m), ctx: ctx });
      };
    }
    // aflevering: dezelfde serie op de andere server, dan dezelfde aflevering (seizoen + nummer)
    var series = ctx && ctx.series;
    var salts = [];
    try { salts = series && B.xs && B.xs.alternatives ? B.xs.alternatives('series', series) : []; } catch (e2) { salts = []; }
    return function (srv) {
      if (sameSrc(srv, origin)) return Promise.resolve(originEntry);
      var a = null;
      salts.forEach(function (x) { if (!a && sameSrc(x.src, srv)) a = x; });
      if (!a) return Promise.resolve(null);
      var target = {}; Object.keys(a.item).forEach(function (k) { target[k] = a.item[k]; }); target._src = a.src;
      return Lib.episodes(target).then(function (r) {
        var eps = (r && r.episodes) || [], hit = null;
        eps.forEach(function (e) { if (!hit && e.season === item.season && e.number === item.episode) hit = e; });
        if (!hit) return null;
        var c = {}; Object.keys(ctx || {}).forEach(function (k) { c[k] = ctx[k]; });
        c.series = target; c.episodes = eps;
        return { item: B.player.episodeItem(hit, target), ctx: c };
      });
    };
  }

  /** Banner (niet-blokkerend); in volledig scherm in het volledige-schermelement, anders zie je hem niet. */
  function showBanner(text) {
    U.toast(text, X.BANNER_MS);
    var t = document.querySelector('.toast'), fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (t && fs && !fs.contains(t)) fs.appendChild(t);
  }

  /** Wie kijkt er op dit account (list_streams): lijst, of null (Gratis, fout of te traag: stil negeren). */
  X.fetchWatchers = function () {
    var A = B.account;
    if (!A || !A.listStreams) return Promise.resolve(null);
    var t = new Promise(function (res) { setTimeout(function () { res(null); }, X.WATCH_TIMEOUT_MS); });
    return Promise.race([Promise.resolve().then(function () { return A.listStreams(); }).then(function (r) { return r && Array.isArray(r.streams) ? r.streams : null; }, function () { return null; }), t]);
  };

  function showNotice(item, playing, rows, again, streams) {
    var n = X.notice(titleOf(item), playing, rows, streams);
    var kids = n.rows.map(function (r) {
      return h('div.b208-row.' + r.state, { role: 'listitem' }, [h('span.b208-name', r.name || ''), h('span.b208-state', r.label)]);
    });
    if (n.watching) n.watching.forEach(function (t) { kids.push(h('div.b208-watch', { role: 'listitem' }, t)); });
    var list = h('div.b208-list', { role: 'list' }, kids);
    var dlg = U.modal({ title: n.title, text: n.text, body: list, cls: 'b208-dlg',
      buttons: [{ label: L('Try again'), primary: true, icon: 'replay', fn: again }, { label: L('Close'), primary: false }] });
    var fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (dlg && dlg.layer && fs && !fs.contains(dlg.layer)) fs.appendChild(dlg.layer);
  }

  /**
   * Zoekt een vrije stream voor item (de server van item is bezet) en opent die met open (de bestaande B.player.open-keten).
   * opts.retry: de oorspronkelijke server ook opnieuw controleren. Er wordt nooit iets gepauzeerd of gestopt, behalve dat
   * open de huidige speler vervangt als er wél een vrije stream is.
   */
  X.search = function (item, ctx, open, self, opts) {
    opts = opts || {};
    var gen = ++reqGen, origin = srcOf(item), okey = keyOf(origin);
    var busyKeys = opts.retry ? [] : ((ctx && ctx.b208Busy) || []).slice();
    if (!opts.retry && busyKeys.indexOf(okey) < 0) busyKeys.push(okey);
    var knownBusy = {};
    busyKeys.forEach(function (k) { knownBusy[k] = true; });
    var servers = [{ id: origin.id, key: okey, name: origin.name || '', origin: true }].concat(otherSources(origin).map(function (s) { return { id: s.id, key: keyOf(s), name: s.name || '', src: s }; }));
    servers[0].src = origin;
    var find = finder(item, ctx, origin);
    var playingNow = currentPlaying();
    function pass(known, fresh) {
      return X.run({
        servers: servers, knownBusy: known,
        candidate: function (s) { return find(s.src); },
        status: function (s) { return P.providerLimit.status(s.src, fresh ? 0 : 5000, X.TIMEOUT_MS); },
        own: function (s) { return ownOn(s.src); }
      });
    }
    function logRows(rows) {
      (rows || []).forEach(function (r) { if (r.state === 'busy' && B.log) B.log('stream', 'bezet ' + (r.name || r.id) + (r.max > 0 ? ' ' + r.active + '/' + r.max : '')); });
    }
    function done(r) {
      if (gen !== reqGen) return;   // intussen een nieuwere poging
      if (!r.found) {
        logRows(r.rows);
        // na de tweede controle: wie kijkt er op dit account (fouten stil negeren)
        X.fetchWatchers().then(function (streams) {
          if (gen !== reqGen) return;
          if (streams && B.log) X.watchLines(streams, Date.now()).forEach(function (t) { B.log('stream', t); });
          showNotice(item, playingNow, r.rows, function () { X.search(item, ctx, open, self, { retry: true }); }, streams);
        });
        return;
      }
      var s = r.found.server, c = r.found.candidate;
      var keys = busyKeys.filter(function (k) { return k !== s.key; });
      open.call(self, c.item, nextCtx(c.ctx, keys));
      if (!s.origin) showBanner(X.banner(origin.name || '', titleOf(item), s.name || ''));
    }
    pass(knownBusy, !!opts.retry).then(function (r) {
      if (gen !== reqGen) return;
      // vóór de melding: één verse tweede controle (zonder bewaarde stand) van elke server die bezet leek; providers lopen achter
      var seemsBusy = !r.found && !opts.retry && r.rows.some(function (x) { return x.state === 'busy'; });
      if (!seemsBusy) return done(r);
      var known2 = {};
      ((ctx && ctx.b208Busy) || []).forEach(function (k) { known2[k] = true; });   // door recover als bezet gemarkeerd: niet opnieuw proberen
      setTimeout(function () {
        if (gen !== reqGen) return;
        pass(known2, true).then(done, function () { done(r); });
      }, X.RECHECK_MS);
    }, function () { /* stil: niets starten, wat speelt blijft spelen */ });
  };

  /** De stream startte niet terwijl de provider vol zit (player.js): zoek verder op de andere servers. */
  X.recover = function (item, ctx, src) {
    if (!X.base || !item || (item.type !== 'live' && item.type !== 'movie' && item.type !== 'episode')) return;
    var c = {}; Object.keys(ctx || {}).forEach(function (k) { c[k] = ctx[k]; });
    var keys = (c.b208Busy || []).slice(); var k0 = keyOf(src);
    if (keys.indexOf(k0) < 0) keys.push(k0);
    c.b208Busy = keys;
    X.search(item, c, X.base, null, {});
  };

  /** B.player.open omwikkelen: eerst controleren, pas daarna (eventueel) de huidige speler afbreken. */
  X.install = function () {
    var base = X.base = B.player.open;
    B.player.open = function (item, ctx) {
      var self = this, args = arguments, gen = ++reqGen;   // een nieuwe open-aanvraag vervangt een nog lopende controle
      if (!X.applies(item, ctx)) return base.apply(self, args);
      var src = srcOf(item);
      var c = P.providerLimit.peek(src, X.TTL_MS);
      if (c !== undefined) {
        if (!X.isBusy(c, ownOn(src))) return base.apply(self, args);
        X.search(item, ctx || {}, base, self, {});
        return null;
      }
      P.providerLimit.status(src, X.TTL_MS, X.TIMEOUT_MS).then(function (c2) {
        if (gen !== reqGen) return;
        if (!X.isBusy(c2, ownOn(src))) base.apply(self, args); else X.search(item, ctx || {}, base, self, {});
      }, function () { if (gen === reqGen) base.apply(self, args); });
      return null;
    };
  };

  if (B.player && B.player.open && U && P && P.providerLimit && P.providerLimit.peek) X.install();
})();
