/*
 * Build 198: afbeelding bij het programma dat nu loopt in de tv-gids, ook als de XMLTV-gids geen <icon> meegeeft.
 * Terugval: de titel zoeken bij TMDB (search/multi) en de achtergrond (backdrop, w780) van de treffer tonen.
 * Gelijk aan Android (Build198Logic.kt, ProgramArt198.kt) en Apple (Build198.swift, docs/ACCOUNT.md "Build 198").
 * Pure logica zonder DOM; unittests: node tools/test/build198_test.js
 *
 * Regels:
 *  - Alleen voor het programma dat nu loopt en dat in beeld is (IntersectionObserver in guide.js).
 *  - Titel opgeschoond (jaartal als hint, aflevering-, seizoen- en haakjesaanduidingen weg); nooit voor nieuws, weer, sport,
 *    reclame en lege, te korte of te lange titels.
 *  - Alleen een film of serie met precies dezelfde titel (genormaliseerd, titel of originele titel), met backdrop, nooit het
 *    genre Nieuws, bij een bekend jaar hooguit 1 jaar ernaast; bij meer treffers de populairste.
 *  - Bewaard per genormaliseerde titel: gevonden 30 dagen, niet gevonden 3 dagen, hooguit 400 titels. Een netwerkfout wordt
 *    niet bewaard (60 s later weer proberen; de gids ververst het Nu-programma elke minuut).
 *  - Begrensd en traag: hooguit 12 titels in de wachtrij (de nieuwste eerst), een zoekopdracht per 1,5 s, hooguit 250 per
 *    sessie. Alleen de programmatitel gaat naar TMDB. Zonder TMDB-sleutel gebeurt er niets.
 */
(function () {
  'use strict';
  var B = window.B = window.B || {};
  var P = B.b198 = {};

  P.MAX_ENTRIES = 400;
  P.HIT_DAYS = 30;
  P.MISS_DAYS = 3;
  P.RETRY_MS = 60000;
  P.MAX_QUEUE = 12;
  P.MAX_PER_SESSION = 250;
  P.SPACING_MS = 1500;
  P.IMAGE_SIZE = 'w780';
  /** TMDB-genre "News" (tv): programma's in dit genre krijgen nooit een afbeelding. */
  P.NEWS_GENRE = 10763;

  var SKIP = ['nieuws', 'journaal', 'news', 'weer', 'weerbericht', 'weather', 'actualiteiten', 'nos', 'sport', 'sportnieuws',
    'voetbal', 'football', 'soccer', 'eredivisie', 'keuken kampioen divisie', 'champions league', 'europa league',
    'conference league', 'formule 1', 'formula 1', 'f1', 'grand prix', 'motogp', 'motorsport', 'tennis', 'wielrennen',
    'tour de france', 'schaatsen', 'darts', 'golf', 'basketbal', 'basketball', 'nba', 'nfl', 'nhl', 'handbal', 'volleybal',
    'hockey', 'rugby', 'cricket', 'boksen', 'mma', 'ufc', 'wedstrijd', 'match', 'live', 'studio', 'olympische spelen',
    'marathon', 'reclame', 'teleshopping', 'teletekst', 'tekst tv', 'gesloten', 'geen informatie', 'no information',
    'programma', 'uitzending', 'to be announced', 'nader te bepalen', 'tba', 'tbc', 'close', 'off air', 'zendpauze'];
  var ARTICLES = ['the', 'de', 'het', 'een', 'a', 'an', 'la', 'le', 'les', 'el', 'der', 'die', 'das'];

  /** Vergelijkbare vorm: kleine letters, zonder accenten en leestekens, enkele spaties, zonder lidwoord vooraan. */
  P.normalize = function (s) {
    var t = String(s == null ? '' : s);
    try { t = t.normalize('NFKD').replace(/\p{M}+/gu, ''); } catch (e) { /* oude browser: zonder accenten-omzetting */ }
    t = t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    var w = t.split(' ').filter(function (x) { return x; });
    if (w.length > 1 && ARTICLES.indexOf(w[0]) >= 0) w.shift();
    return w.join(' ');
  };

  /** Komt een van de woorden/zinnen uit SKIP als heel woord voor in de titel? */
  function skipped(s) {
    var t = ' ' + P.normalizeFlat(s) + ' ';
    for (var i = 0; i < SKIP.length; i++) if (t.indexOf(' ' + SKIP[i] + ' ') >= 0) return true;
    return false;
  }
  /** Zonder het lidwoord weg te halen (voor de woordenlijst). */
  P.normalizeFlat = function (s) {
    var t = String(s == null ? '' : s);
    try { t = t.normalize('NFKD').replace(/\p{M}+/gu, ''); } catch (e) { /* stil */ }
    return t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  };

  var YEAR = /\(((?:18|19|20)\d{2})\)/;
  var PREFIX = /^(?:film|serie|docu|documentaire|speelfilm|kinderfilm|tv-film)\s*:\s*/i;
  var EPISODE = /\s*[-:|]?\s*\b(?:s\d{1,2}\s*[ea]\d{1,3}|afl(?:evering)?\.?\s*\d+|ep(?:isode)?\.?\s*\d+|seizoen\s*\d+|season\s*\d+|\d{1,2}x\d{1,3})\b.*$/i;

  /** Programmatitel uit de gids -> {title, year}, of null als er geen afbeelding bij hoort of te zoeken valt. */
  P.query = function (raw) {
    if (raw == null) return null;
    var s = String(raw).replace(/\u00a0/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (!s || s.length > 120) return null;
    var m = YEAR.exec(s);
    var year = m ? parseInt(m[1], 10) : null;
    s = s.replace(YEAR, ' ').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
    s = s.replace(PREFIX, '').replace(EPISODE, '');
    s = s.split(/\s+/).filter(function (x) { return x; }).join(' ').replace(/^[ \-:|.,]+|[ \-:|.,]+$/g, '');
    if (s.length < 3 || s.length > 60 || !/\p{L}/u.test(s)) return null;
    if (skipped(s)) return null;
    if (P.normalize(s).length < 3) return null;
    return { title: s, year: year };
  };

  /** Cachesleutel (genormaliseerde titel | jaar of 0); null = geen afbeelding te zoeken. */
  P.key = function (raw) {
    var q = P.query(raw);
    return q ? P.normalize(q.title) + '|' + (q.year || 0) : null;
  };

  /** Zoektermen in volgorde: de hele titel, en bij "Naam: ondertitel" ook alleen de naam (minstens 4 tekens). */
  P.searches = function (q) {
    var out = [q.title];
    var i = q.title.indexOf(':');
    var head = i >= 0 ? q.title.slice(0, i).trim() : '';
    if (head.length >= 4 && head !== q.title) out.push(head);
    return out;
  };

  /**
   * Treffer {mediaType, names[], year, backdrop, genres[], popularity}: dezelfde titel, film of serie met backdrop, niet Nieuws,
   * jaar hooguit 1 ernaast; de populairste wint. Geeft de backdrop of null.
   */
  P.pick = function (q, term, hits) {
    var wanted = [P.normalize(term), P.normalize(q.title)].filter(function (x) { return x.length >= 3; });
    var best = null;
    (hits || []).forEach(function (h) {
      if (!h || (h.mediaType !== 'movie' && h.mediaType !== 'tv') || !h.backdrop) return;
      if ((h.genres || []).indexOf(P.NEWS_GENRE) >= 0) return;
      if (!(h.names || []).some(function (n) { return wanted.indexOf(P.normalize(n)) >= 0; })) return;
      if (q.year != null && h.year != null && Math.abs(h.year - q.year) > 1) return;
      if (!best || (h.popularity || 0) > (best.popularity || 0)) best = h;
    });
    return best ? best.backdrop : null;
  };

  /** TMDB-pad (/abc.jpg) -> adres; null bij een ongeldig pad. */
  P.imageURL = function (path) {
    var p = typeof path === 'string' ? path.trim() : '';
    return /^\/[A-Za-z0-9_\-]{3,80}\.(?:jpg|jpeg|png|webp)$/.test(p) ? 'https://image.tmdb.org/t/p/' + P.IMAGE_SIZE + p : null;
  };

  /** Regel {u: adres of null (niet gevonden), at: ms}: nog bruikbaar? */
  P.fresh = function (e, now) {
    if (!e || typeof e.at !== 'number' || now < e.at - 3600000) return false;
    return now - e.at < (e.u ? P.HIT_DAYS : P.MISS_DAYS) * 86400000;
  };

  /** Sleutels die weg moeten om hooguit max te houden (verlopen eerst, dan de oudste). */
  P.trim = function (entries, now, max) {
    max = max == null ? P.MAX_ENTRIES : max;
    var drop = [], rest = [];
    Object.keys(entries || {}).forEach(function (k) { (P.fresh(entries[k], now) ? rest : drop).push(k); });
    if (rest.length > max) {
      rest.sort(function (a, b) { return entries[a].at - entries[b].at; });
      drop = drop.concat(rest.slice(0, rest.length - max));
    }
    return drop;
  };

  /** Wachtrij: een nieuwe sleutel komt achteraan (de nieuwste is eerst aan de beurt); boven max valt de oudste af. */
  P.enqueue = function (queue, key, max) {
    max = max == null ? P.MAX_QUEUE : max;
    if (queue.indexOf(key) >= 0) return queue;
    var q = queue.concat([key]);
    return q.length > max ? q.slice(q.length - max) : q;
  };

  /** Mag er nu een zoekopdracht? Minstens SPACING_MS sinds de vorige en hooguit MAX_PER_SESSION in deze sessie. */
  P.mayLookup = function (sinceLastMs, doneThisSession) {
    return doneThisSession < P.MAX_PER_SESSION && sinceLastMs >= P.SPACING_MS;
  };

  // MARK: ophalen (alleen in de browser; de tests laden alleen het bovenste deel)

  var IDB = 'programArt198';
  var entries = {}, loaded = false, loading = null, savedTimer = null;
  var queue = [], queued = {}, waiting = {}, running = false, lastAt = 0, done = 0, retryAt = {};

  function hasKey() { return !!(B.ageRatings && B.ageRatings.hasKey && B.ageRatings.hasKey()); }

  function load() {
    if (loaded) return Promise.resolve();
    if (loading) return loading;
    loading = (B.idb ? B.idb.get(IDB) : Promise.resolve(null)).then(function (v) {
      var now = Date.now();
      if (v && typeof v === 'object') Object.keys(v).forEach(function (k) {
        var e = v[k];
        if (e && P.fresh(e, now) && (e.u == null || /^https:\/\/image\.tmdb\.org\//.test(e.u))) entries[k] = e;
      });
      loaded = true;
    }, function () { loaded = true; });
    return loading;
  }
  function save() {
    clearTimeout(savedTimer);
    savedTimer = setTimeout(function () { if (B.idb) B.idb.set(IDB, entries); }, 4000);
  }
  if (B.on) B.on('wipe', function () { entries = {}; queue = []; queued = {}; waiting = {}; retryAt = {}; if (B.idb) B.idb.set(IDB, {}); });

  /** Het bewaarde adres bij deze programmatitel (uit het geheugen), of null. */
  P.cached = function (title) {
    var k = P.key(title);
    var e = k && entries[k];
    return e && e.u && P.fresh(e, Date.now()) ? e.u : null;
  };

  /**
   * Zet de afbeelding bij deze titel in de wachtrij; cb(adres) volgt zodra die er is. Doet niets zonder TMDB-sleutel, bij een
   * titel waar nooit een afbeelding bij hoort, bij een verse cacheregel (alleen cb), na een fout (60 s) of als de sessie vol is.
   */
  P.request = function (title, cb) {
    var q = P.query(title), k = q && P.key(title);
    if (!q || !k || !hasKey()) return;
    load().then(function () {
      var now = Date.now(), e = entries[k];
      if (P.fresh(e, now)) { if (e.u && cb) cb(e.u); return; }
      if ((retryAt[k] || 0) > now || done >= P.MAX_PER_SESSION) return;
      if (cb) (waiting[k] = waiting[k] || []).push(cb);
      if (queued[k]) return;
      var next = P.enqueue(queue, k);
      queue.forEach(function (x) { if (next.indexOf(x) < 0) { delete queued[x]; delete waiting[x]; } });
      queue = next;
      queued[k] = q;
      if (!running) { running = true; setTimeout(work, Math.max(0, P.SPACING_MS - (Date.now() - lastAt))); }
    });
  };

  function work() {
    if (done >= P.MAX_PER_SESSION) { queue = []; queued = {}; waiting = {}; }
    var k = queue.pop();
    if (!k) { running = false; return; }
    var q = queued[k];
    delete queued[k];
    if (!q) { work(); return; }
    lastAt = Date.now();
    done++;
    resolve(k, q).then(function () {}, function () { /* stil */ }).then(function () {
      if (queue.length) setTimeout(work, P.SPACING_MS); else running = false;
    });
  }

  function lang() { return B.discover && B.discover.tmdbLang ? B.discover.tmdbLang() : 'en-US'; }

  function resolve(k, q) {
    var terms = P.searches(q), i = 0;
    function fail() { retryAt[k] = Date.now() + P.RETRY_MS; delete waiting[k]; }
    function next() {
      if (i >= terms.length) return finish(null);
      var term = terms[i++];
      return B.ageRatings.tmdb('/search/multi', [['query', term], ['language', lang()], ['include_adult', 'false'], ['page', '1']]).then(function (r) {
        if (!r) return fail();
        var hits = (r.results || []).map(function (x) {
          return {
            mediaType: x.media_type || '', names: [x.title, x.name, x.original_title, x.original_name].filter(function (n) { return typeof n === 'string' && n; }),
            year: parseInt(String(x.release_date || x.first_air_date || '').slice(0, 4), 10) || null,
            backdrop: P.imageURL(x.backdrop_path), genres: Array.isArray(x.genre_ids) ? x.genre_ids : [], popularity: +x.popularity || 0
          };
        });
        var url = P.pick(q, term, hits);
        return url ? finish(url) : next();
      }, fail);
    }
    function finish(url) {
      var now = Date.now();
      entries[k] = { u: url, at: now };
      P.trim(entries, now).forEach(function (x) { delete entries[x]; });
      save();
      var cbs = waiting[k] || [];
      delete waiting[k];
      if (url) cbs.forEach(function (f) { try { f(url); } catch (e) { /* stil */ } });
    }
    return next();
  }
})();
