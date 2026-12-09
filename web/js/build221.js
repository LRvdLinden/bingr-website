/*
 * Build 221 (contract: iptv-ios-appletv docs/SYNC221.md): Mijn lijst en Trakt.
 *   1. De knop Mijn lijst herkent een titel onder elke server-id (tmdb-sleutel of een sleutel met hetzelfde TMDB-id) en haalt
 *      hem bij uitzetten overal weg.
 *   2. Met Trakt gekoppeld (hoofdprofiel): Mijn lijst en de Trakt-kijklijst ("Beginnen met kijken") lopen twee kanten op
 *      synchroon, direct na een wijziging en bij het openen/verversen, met een derde snapshot (`synced`) zodat verwijderen
 *      ook meegaat en toevoegen wint.
 *   3. Met Trakt gekoppeld: "Voor jou" begint met de Trakt-aanbevelingen en er is een rij Populair (Trakt) onder Top 10.
 * Het eerste deel (B.p221) is pure logica zonder DOM, getest in tools/test/build221_test.js.
 */
(function (root) {
  'use strict';
  var B = root.B = root.B || {};
  var P = B.p221 = {};
  var ZERO = '00000000-0000-0000-0000-000000000000';

  // MARK: pure logica

  /** Entry = (soort, TMDB-id) als tekst: "movie:603" of "tv:1396". */
  P.entry = function (isShow, tmdb) { return (isShow ? 'tv:' : 'movie:') + tmdb; };
  P.parseEntry = function (e) {
    var m = /^(movie|tv):(\d+)$/.exec(String(e));
    return m && +m[2] > 0 ? { isShow: m[1] === 'tv', tmdb: +m[2] } : null;
  };
  /** "tmdb-movie-603" / "tmdb-tv-1396" (het item-deel van een sleutel) → entry, anders null. */
  P.entryOfItem = function (item) {
    var m = /^tmdb-(movie|tv)-(\d+)$/.exec(String(item || ''));
    return m && +m[2] > 0 ? m[1] + ':' + (+m[2]) : null;
  };
  /** Sleutel voor een nieuwe TMDB-titel in Mijn lijst. */
  P.keyOf = function (sid, entry) {
    var e = P.parseEntry(entry);
    return e ? sid + '|tmdb-' + (e.isShow ? 'tv' : 'movie') + '-' + e.tmdb : null;
  };
  function uniq(a) { var s = Object.create(null), o = []; (a || []).forEach(function (e) { if (!s[e]) { s[e] = 1; o.push(e); } }); return o; }
  function setOf(a) { var s = Object.create(null); (a || []).forEach(function (e) { s[e] = 1; }); return s; }

  /**
   * Plan van de synchronisatie (T = Trakt, L = lijst, S = laatste geslaagde stand of null), zoals in het contract:
   *   S = null (eerste keer): samenvoegen; anders per kant wat nieuw of weg is ten opzichte van S.
   */
  P.plan = function (T, L, S) {
    T = uniq(T); L = uniq(L);
    var t = setOf(T), l = setOf(L), r = { addToList: [], removeFromList: [], addToTrakt: [], removeFromTrakt: [] };
    if (S == null) {
      r.addToList = T.filter(function (e) { return !l[e]; });
      r.addToTrakt = L.filter(function (e) { return !t[e]; });
      return r;
    }
    S = uniq(S);
    var s = setOf(S);
    r.addToList = T.filter(function (e) { return !s[e] && !l[e]; });
    r.removeFromList = S.filter(function (e) { return !t[e] && l[e]; });
    r.addToTrakt = L.filter(function (e) { return !s[e] && !t[e]; });
    r.removeFromTrakt = S.filter(function (e) { return !l[e] && t[e]; });
    return r;
  };
  /**
   * Nieuwe `synced`: (T ∪ addToTrakt ∪ addToList) − removeFromList − removeFromTrakt. Mislukte Trakt-aanroepen (failed.add,
   * failed.remove) tellen niet mee: niet toegevoegde titels blijven buiten, niet verwijderde blijven erin (volgende ronde opnieuw).
   */
  P.nextSynced = function (plan, T, failed) {
    failed = failed || {};
    var fa = setOf(failed.add), fr = setOf(failed.remove);
    var out = uniq(T.concat(plan.addToTrakt.filter(function (e) { return !fa[e]; }), plan.addToList));
    var gone = setOf(plan.removeFromList.concat(plan.removeFromTrakt.filter(function (e) { return !fr[e]; })));
    return out.filter(function (e) { return !gone[e]; });
  };
  /**
   * Entries van de sleutels in Mijn lijst. resolve(key) → entry of null (nu onbekend); memory = {sleutel: entry} uit eerdere
   * rondes: een sleutel die nu niet te herleiden is (catalogus nog niet geladen) telt toch mee, zodat hij niet voor
   * "verwijderd" wordt aangezien. Geeft {entries, memory}; memory bevat alleen sleutels die er nog staan.
   */
  P.entriesOfKeys = function (keys, resolve, memory) {
    memory = memory || {};
    var out = [], mem = {}, seen = Object.create(null);
    (keys || []).forEach(function (k) {
      var e = null;
      try { e = resolve(k); } catch (x) { e = null; }
      if (!e && memory[k] && P.parseEntry(memory[k])) e = memory[k];
      if (!e) return;
      mem[k] = e;
      if (!seen[e]) { seen[e] = 1; out.push(e); }
    });
    return { entries: out, memory: mem };
  };
  /** Alle sleutels van deze titel (op elke server, tmdb- en bibliotheeksleutels). */
  P.keysOfEntry = function (keys, entry, resolve) {
    return (keys || []).filter(function (k) { var e = null; try { e = resolve(k); } catch (x) { e = null; } return e === entry; });
  };
  /** Server-id voor een nieuwe tmdb-sleutel: eerst wat al in Mijn lijst staat (liefst van een tmdb-sleutel), anders de hoofdserver. */
  P.pickSid = function (keys, mainSid) {
    var first = null, firstTmdb = null;
    (keys || []).forEach(function (k) {
      var i = String(k).indexOf('|');
      if (i <= 0) return;
      var sid = k.slice(0, i);
      if (!first) first = sid;
      if (!firstTmdb && P.entryOfItem(k.slice(i + 1))) firstTmdb = sid;
    });
    return firstTmdb || first || mainSid || ZERO;
  };
  /** Films en series afwisselend (film eerst), hooguit max. */
  P.mix = function (movies, shows, max) {
    var out = [], n = Math.max(movies.length, shows.length);
    for (var i = 0; i < n && out.length < max; i++) {
      if (i < movies.length && out.length < max) out.push(movies[i]);
      if (i < shows.length && out.length < max) out.push(shows[i]);
    }
    return out;
  };
  /**
   * Trakt-titels ([{isShow, tmdb, title, year}]) → titels van de servers ([{type, item}]): eerst op TMDB-id, anders op
   * genormaliseerde titel en jaar (±1). idx = {byTmdb(isShow, tmdb), byTitle(isShow, title, year)} → item of null. Elke titel
   * één keer.
   */
  P.matchTrakt = function (list, idx) {
    var out = [], seen = Object.create(null);
    (list || []).forEach(function (t) {
      var hit = null;
      if (t.tmdb) hit = idx.byTmdb(t.isShow, t.tmdb);
      if (!hit && t.title) hit = idx.byTitle(t.isShow, t.title, t.year || 0);
      if (!hit) return;
      var k = (t.isShow ? 's' : 'm') + ':' + (t.tmdb || t.title);
      if (seen[k]) return;
      seen[k] = 1;
      out.push({ type: t.isShow ? 'series' : 'movie', item: hit });
    });
    return out;
  };
  /** Trakt-object (film of serie) → {isShow, tmdb, title, year} of null. */
  P.traktItem = function (o, isShow) {
    if (!o || typeof o !== 'object') return null;
    var ids = o.ids || {};
    var tmdb = parseInt(ids.tmdb, 10);
    var title = typeof o.title === 'string' ? o.title : '';
    if (!(tmdb > 0) && !title) return null;
    return { isShow: !!isShow, tmdb: tmdb > 0 ? tmdb : 0, title: title, year: parseInt(o.year, 10) || 0 };
  };
  /** Antwoord van /sync/watchlist → entries (alleen films en series met een TMDB-id). */
  P.watchlistEntries = function (list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (w) {
      if (!w) return;
      var o = w.type === 'movie' ? w.movie : w.type === 'show' ? w.show : null;
      var t = P.traktItem(o, w.type === 'show');
      if (t && t.tmdb) out.push(P.entry(t.isShow, t.tmdb));
    });
    return uniq(out);
  };
  /** Bij veel verwijderingen tegelijk is er waarschijnlijk iets mis (lege lijst door een fout): dan niets verwijderen. */
  P.tooManyRemovals = function (removals, total) { return removals > 10 && removals > total / 2; };

  // MARK: aansluiting op de webspeler

  if (!B.screens || !B.trakt || !B.data || !B.xs) return;
  var D = B.data, S = B.screens, X = B.xs, T = B.trakt, Lib = B.lib, U = B.ui;
  var L = function () { return B.L.apply(null, arguments); };

  function profile() { return B.app && B.app.profile; }
  function lower(s) { return String(s == null ? '' : s).toLowerCase(); }

  /** Entry van een sleutel in Mijn lijst: tmdb-sleutel, catalogmeta (soort en TMDB-id) of de bibliotheek van die server. */
  function resolveKey(k) {
    var i = String(k).indexOf('|');
    if (i <= 0) return null;
    var item = k.slice(i + 1), e = P.entryOfItem(item);
    if (e) return e;
    var m = X.meta(k);
    if (m && (m.k === 'movie' || m.k === 'series') && X.tmdbOf(m)) return P.entry(m.k === 'series', X.tmdbOf(m));
    try {
      var v = X.view ? X.view(k.slice(0, i)) : null, hit = v && v.byId ? v.byId[item] : null;
      if (hit && (hit.type === 'movie' || hit.type === 'series') && X.tmdbOf(hit.item)) return P.entry(hit.type === 'series', X.tmdbOf(hit.item));
    } catch (x) { /* bibliotheek nog niet klaar */ }
    return null;
  }
  // build 229: sleutels van BingrTV ("bingrtv|bingrtv:<uuid>") horen bij geen server en geen Trakt-titel: nooit meenemen
  function allKeys() { return D.setList('myList').filter(function (k) { return String(k).indexOf('|') > 0 && !/^bingrtv\|/i.test(String(k)); }); }

  /** Entry van een tegel of item (soort uit type, anders uit het item), of null als er geen TMDB-id bekend is. */
  function entryOfItem(x, type) {
    if (!x) return null;
    var id = String(x.id == null ? '' : x.id), e = P.entryOfItem(id);
    if (e) return e;
    var t = X.tmdbOf(x);
    if (!t) { var m = x._key ? X.meta(x._key) : null; t = m && X.tmdbOf(m); }
    if (!t) return null;
    var show = type === 'series' || type === 'tv' ? true : type === 'movie' ? false : (x.episodes || x.seasons || x.isShow) ? true : null;
    return show == null ? null : P.entry(show, t);
  }
  /** Alle sleutels in Mijn lijst van dezelfde titel (andere server-id's en schrijfwijzen), voor de knop en het uitzetten. */
  B.b221 = {
    sameTitleKeys: function (x, type) {
      var e = entryOfItem(x, type);
      return e ? P.keysOfEntry(allKeys(), e, resolveKey) : [];
    }
  };

  // MARK: synchronisatie Mijn lijst en Trakt-kijklijst

  var SKEY = 'bingr.traktListSynced.v1';
  function loadSynced() {
    var p = profile();
    if (!p) return null;
    try {
      var all = JSON.parse(localStorage.getItem(SKEY) || '{}') || {}, o = all[lower(p.id)];
      if (o && Array.isArray(o.e)) return { e: o.e.filter(function (x) { return P.parseEntry(x); }), m: o.m && typeof o.m === 'object' ? o.m : {} };
      return { e: null, m: o && o.m && typeof o.m === 'object' ? o.m : {} };
    } catch (x) { return { e: null, m: {} }; }
  }
  function saveSynced(entries, memory) {
    var p = profile();
    if (!p) return;
    try {
      var all = JSON.parse(localStorage.getItem(SKEY) || '{}') || {};
      all[lower(p.id)] = { e: entries, m: memory };
      localStorage.setItem(SKEY, JSON.stringify(all));
    } catch (x) { /* geen opslag: volgende keer weer samenvoegen */ }
  }
  function mainSid() { var s = D.sourceById ? D.sourceById(D.mainSourceID) : null; return s ? s.id : (D.sources && D.sources[0] ? D.sources[0].id : null); }
  function eligible() {
    var p = profile();
    return !!p && !(B.app.isKids && B.app.isKids()) && T.isLoggedIn() && T.allowed() && D.isMain(p) && !!D.setList && !!(D.profiles && D.profiles.length);
  }
  var running = false, again = false, timer = 0, lastSig = null;
  function bodyOf(entries) {
    var b = {}, m = [], s = [];
    entries.forEach(function (e) { var p = P.parseEntry(e); if (!p) return; (p.isShow ? s : m).push({ ids: { tmdb: p.tmdb } }); });
    if (m.length) b.movies = m;
    if (s.length) b.shows = s;
    return b;
  }
  function postWatchlist(entries, add) {
    if (!entries.length) return Promise.resolve(true);
    return T._call('POST', add ? '/sync/watchlist' : '/sync/watchlist/remove', bodyOf(entries)).then(function (r) { return r.status >= 200 && r.status < 300; }, function () { return false; });
  }
  function run() {
    if (running) { again = true; return Promise.resolve(); }
    if (!eligible() || !(X.ready && X.ready())) return Promise.resolve();
    running = true; again = false;
    var p0 = profile();
    return T._get('/sync/watchlist').then(function (list) {
      if (profile() !== p0 || !eligible()) return;
      var trakt = P.watchlistEntries(list);
      var syn = loadSynced() || { e: null, m: {} };
      var keys = allKeys();
      var got = P.entriesOfKeys(keys, resolveKey, syn.m);
      var plan = P.plan(trakt, got.entries, syn.e);
      // vangnet: veel verwijderingen tegelijk (lege lijst door een fout) niet uitvoeren
      var total = Math.max(trakt.length, got.entries.length, (syn.e || []).length);
      if (P.tooManyRemovals(plan.removeFromList.length, total)) plan.removeFromList = [];
      if (P.tooManyRemovals(plan.removeFromTrakt.length, total)) plan.removeFromTrakt = [];
      // lokaal toepassen
      var sid = P.pickSid(keys, mainSid());
      plan.addToList.forEach(function (e) { var k = P.keyOf(sid, e); if (k) D.toggleSet('myList', k, true); });
      plan.removeFromList.forEach(function (e) { P.keysOfEntry(allKeys(), e, resolveKey).forEach(function (k) { D.toggleSet('myList', k, false); }); });
      // naar Trakt
      return Promise.all([postWatchlist(plan.addToTrakt, true), postWatchlist(plan.removeFromTrakt, false)]).then(function (ok) {
        var failed = { add: ok[0] ? [] : plan.addToTrakt, remove: ok[1] ? [] : plan.removeFromTrakt };
        var next = P.nextSynced(plan, trakt, failed);
        var after = P.entriesOfKeys(allKeys(), resolveKey, got.memory);
        saveSynced(next, after.memory);
        if (plan.addToList.length || plan.removeFromList.length) B.emit('traktRows');
      });
    }).catch(function (e) { B.log('trakt', 'lijst: ' + ((e && e.message) || 'fout')); })
      .then(function () { running = false; if (again) { again = false; schedule(1500); } });
  }
  function schedule(ms) { clearTimeout(timer); timer = setTimeout(run, ms); }
  B.b221.syncSoon = function (ms) { if (eligible()) schedule(ms == null ? 300 : ms); };
  B.b221.syncNow = run;
  B.b221._plan = P.plan;

  // (a) na elke Trakt-verversing (start, terug op de voorgrond, elke 15 minuten, na koppelen)
  var origRefresh = T.refresh;
  T.refresh = function () {
    return Promise.resolve(origRefresh.apply(T, arguments)).then(function (r) { schedule(500); return r; });
  };
  // (b) 3 s na elke wijziging van Mijn lijst
  B.on('profileData', function () {
    if (!profile() || !D.setList) return;
    var sig = D.setList('myList').slice().sort().join('\n');
    if (lastSig === null) { lastSig = sig; return; }
    if (sig === lastSig) return;
    lastSig = sig;
    if (eligible()) schedule(3000);
  });
  B.on('signedOut', function () { clearTimeout(timer); lastSig = null; });

  // MARK: Mijn lijst-knop en kaartmenu (punt 1): zie mybingr.js (listKeys) en screens.js (detail)

  // MARK: Voor jou en Populair met Trakt (punt 4)

  var TTL = 3600000, cache = {}, asked = {};
  function pick(list, isShow) { return (list || []).map(function (o) { return P.traktItem(o, isShow); }).filter(Boolean); }
  /** key: 'rec' | 'pop' → {at, items} uit Trakt (films en series afwisselend), in het geheugen een uur; haalt zo nodig op de achtergrond op. */
  function traktList(key) {
    var c = cache[key];
    if (c && Date.now() - c.at < TTL) return c.items;
    if (!asked[key] && eligible()) {
      asked[key] = true;
      var recs = key === 'rec';
      var q = recs ? [['limit', '50'], ['ignore_collected', 'false']] : [['limit', '40']];
      Promise.all([T._get(recs ? '/recommendations/movies' : '/movies/popular', q, recs ? undefined : false),
        T._get(recs ? '/recommendations/shows' : '/shows/popular', q, recs ? undefined : false)]).then(function (r) {
        cache[key] = { at: Date.now(), items: P.mix(pick(r[0], false), pick(r[1], true), 100) };
        asked[key] = false;
        B.emit('traktRows');
      }, function () { asked[key] = false; if (!cache[key]) cache[key] = { at: Date.now() - TTL + 120000, items: [] }; });
    }
    return c ? c.items : null;
  }
  /** Index op alle servers: TMDB-id en titel+jaar → item (eerste treffer). */
  function indexOf() {
    var libs = X.libs ? X.libs(null) : [Lib.lib];
    return Lib.memo('b221idx:' + Lib.version + ':' + X.version + ':' + libs.length, function () {
      var byT = Object.create(null), byN = Object.create(null);
      libs.forEach(function (lib) {
        [['m', lib.movies || []], ['s', lib.series || []]].forEach(function (pl) {
          pl[1].forEach(function (x) {
            var t = X.tmdbOf(x);
            if (t && !byT[pl[0] + t]) byT[pl[0] + t] = x;
            var n = X.looseNorm ? X.looseNorm(x.rawTitle || x.title) : X.normTitle(x.rawTitle || x.title);
            if (n) { var k = pl[0] + n; (byN[k] = byN[k] || []).push(x); }
          });
        });
      });
      return {
        byTmdb: function (isShow, tmdb) { return byT[(isShow ? 's' : 'm') + tmdb] || null; },
        byTitle: function (isShow, title, year) {
          var n = X.looseNorm ? X.looseNorm(title) : X.normTitle(title);
          var c = n ? byN[(isShow ? 's' : 'm') + n] : null;
          if (!c) return null;
          if (year) {
            for (var i = 0; i < c.length; i++) { var y = X.yearOf(c[i]); if (y && Math.abs(y - year) <= 1) return c[i]; }
            // zonder jaar bij de server: alleen als er precies één titel met deze naam is
            var noYear = c.filter(function (x) { return !X.yearOf(x); });
            return noYear.length === 1 && c.length === 1 ? noYear[0] : null;
          }
          return c.length === 1 ? c[0] : null;
        }
      };
    });
  }
  function thumbDown(t) {
    try { return !!(t.tmdb && B.b179ui && B.b179ui.thumbOf && B.b179ui.thumbOf('tmdb:' + (t.isShow ? 'tv' : 'movie') + ':' + t.tmdb) === -1); } catch (e) { return false; }
  }
  function matched(key, max) {
    var list = traktList(key);
    if (!list || !list.length) return [];
    var hits = P.matchTrakt(list.filter(function (t) { return !thumbDown(t); }), indexOf());
    hits = hits.filter(function (h) { return !(S.forYouDone && S.forYouDone(h.type, h.item)); });
    return (S.dedupeRow ? S.dedupeRow(hits) : hits).slice(0, max);
  }
  function kids() { return !!(B.app && B.app.isKids && B.app.isKids()); }
  function traktOn() { return eligible() && !kids(); }

  // Voor jou: de Trakt-aanbevelingen eerst, daarna de eigen logica (zonder dubbele titels), samen hooguit 30
  var baseForYou = S.forYou;
  S.forYou = function () {
    var base = baseForYou.apply(S, arguments);
    if (!traktOn()) return base;
    var tr = matched('rec', 30);
    if (!tr.length) return base;
    var seen = Object.create(null), out = [];
    function wk(h) { return (X.workKey && X.workKey(h.type, h.item)) || (h.type + '|' + h.item.id); }
    tr.concat(base.items || []).forEach(function (h) { var k = wk(h); if (seen[k]) return; seen[k] = 1; out.push(h); });
    return { popular: false, items: out.slice(0, 30), trakt: true };
  };
  // Rij Populair (Trakt) direct onder Top 10 (rij-id traktPopular), alleen met Trakt gekoppeld en minstens 4 titels
  S.traktPopularRow = function () {
    if (!traktOn()) return null;
    var hits = matched('pop', 20);
    if (hits.length < 4) return null;
    return U.row(L('Popular'), hits.map(function (hit) { return S.posterCard(hit.item, hit.type, { kindBadge: true }); }));
  };
  var K = S.homeKnownKeys;
  if (K && K.indexOf('traktPopular') < 0) K.splice(K.indexOf('top10') + 1, 0, 'traktPopular');
  var baseTitle = S.homeRowTitle;
  S.homeRowTitle = function (key) { return key === 'traktPopular' ? L('Popular') : baseTitle.apply(S, arguments); };
  // warm houden: bij het openen alvast ophalen (zodat Voor jou en Populair er direct zijn)
  B.on('library', function () { if (traktOn()) { traktList('rec'); traktList('pop'); } });
  B.on('traktStatus', function () { if (traktOn() && !cache.rec) { traktList('rec'); traktList('pop'); } });
})(typeof window !== 'undefined' ? window : globalThis);
