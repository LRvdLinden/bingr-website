/*
 * Bibliotheek van de actieve server: laden (M3U, Xtream, Stalker), cachen in IndexedDB, tv-gids,
 * en filteren zoals Playlists.apply op Android: aanpassingen (hernoemd, verborgen, samengevoegd, volgorde),
 * kinderslot (vergrendelde groepen, 18+ automatisch) en de leeftijdsgrens / het kinderprofiel.
 */
(function () {
  'use strict';
  var B = window.B;
  var D = B.data;
  var P = B.providers;
  var L = function () { return B.L.apply(null, arguments); };
  var Lib = B.lib = {};

  Lib.source = null;
  Lib.raw = { channels: [], movies: [], series: [], epg: {} };
  Lib.lib = Lib.raw;
  Lib.loading = false;
  Lib.error = null;
  Lib.episodeCache = {};
  var gen = 0;

  // MARK: kinderslot en leeftijd (= ParentalControl.kt)

  var PC = B.parental = {};
  var adultWords = ['adult', 'xxx', '18+', '+18', 'porn', 'erotic', 'erotiek', 'for adults'];
  var kidsWords = ['kid', 'kinder', 'child', 'junior', 'jeugd', 'cartoon', 'animat', 'disney', 'nick', 'pixar', 'dreamworks',
    'family', 'familie', 'enfant', 'jeunesse', 'niños', 'infantil', 'bambini', 'ragazzi', 'çocuk', 'cocuk', 'dzieci', 'bajki',
    'kika', 'zapp', 'baby', 'boomerang', 'cbeebies', 'pbs kids', 'toon', 'أطفال', '儿童', '动画'];
  var notKidsWords = ['anime', 'hentai', 'horror', 'thriller', 'family guy'];
  var kidsChannelWords = ['kids', 'kinder', 'junior', 'cartoon', 'disney', 'nick', 'boomerang', 'cbeebies', 'baby', 'zapp', 'kika',
    'toon', 'jeugd', 'jeunesse', 'pbs kids', 'duck tv', 'jimjam', 'minimax', 'pop kids'];
  function anyIn(s, words) { for (var i = 0; i < words.length; i++) if (s.indexOf(words[i]) >= 0) return true; return false; }
  PC.isAdultGroup = function (g) { return anyIn(String(g || '').toLowerCase(), adultWords); };
  PC.isKidsGroup = function (g) {
    var l = String(g || '').toLowerCase();
    return !PC.isAdultGroup(g) && !anyIn(l, notKidsWords) && anyIn(l, kidsWords);
  };
  /**
   * build 140: kindercategorie (contract in docs/ACCOUNT.md, "Kinderprofielen"): categorienaam zoals de server hem levert,
   * kleine letters zonder accenten en zonder landprefix ("NL | ", "NL: ", "NL - ", "|NL| ", "[NL] ", "(NL) ", herhaald);
   * nooit met adult/xxx/18+/+18/porn/erotic/erotiek; wel met een kinderwoord (woordbegin of heel woord). Niet: anime.
   */
  var KIDS_START = ['kinder', 'kids', 'children', 'familie', 'family', 'jeugd', 'cartoon', 'animatie', 'animation', 'disney', 'pixar',
    'nickelodeon', 'peuter', 'kleuter', 'ketnet', 'zappelin', 'jetix', 'boomerang'];
  var KIDS_WHOLE = ['kid', 'child', 'baby', 'junior', 'nick jr', 'z@pp'];
  var KIDS_NEVER = ['adult', 'xxx', '18+', '+18', 'porn', 'erotic', 'erotiek'];
  var ALNUM = (function () { try { new RegExp('\\p{L}', 'u'); return '\\p{L}\\p{N}'; } catch (e) { return 'a-z0-9\\u00c0-\\uffff'; } })();
  function esc(w) { return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var KIDS_RE = new RegExp('(?:^|[^' + ALNUM + '])(?:(?:' + KIDS_START.map(esc).join('|') + ')|(?:' + KIDS_WHOLE.map(esc).join('|') + ')(?![' + ALNUM + ']))',
    ALNUM.charAt(1) === 'p' ? 'u' : '');
  var CC_PREFIX = /^\s*(?:[a-z]{2,3}\s*(?:\||:|-|–)\s*|\|\s*[a-z]{2,3}\s*\|\s*|\[\s*[a-z]{2,3}\s*\]\s*|\(\s*[a-z]{2,3}\s*\)\s*)/;
  PC.kidsCategoryName = function (g) {
    var s = B.fold(g).trim(), prev = null;
    while (s && s !== prev) { prev = s; s = s.replace(CC_PREFIX, ''); }
    return s;
  };
  var kidsMemo = Object.create(null);
  PC.isKidsCategory = function (g) {
    var k = String(g == null ? '' : g);
    if (k in kidsMemo) return kidsMemo[k];
    var n = PC.kidsCategoryName(k);
    var ok = !!n && !KIDS_NEVER.some(function (w) { return n.indexOf(w) >= 0; }) && KIDS_RE.test(n);
    kidsMemo[k] = ok;
    return ok;
  };
  PC.channelAllowedFor = function (name, group, limit, strict) {
    if (limit == null) return true;
    if (PC.isAdultGroup(group) || PC.isAdultGroup(name)) return false;
    if (!strict) return true;
    if (PC.isKidsGroup(group)) return true;
    var n = String(name || '').toLowerCase();
    return !anyIn(n, notKidsWords) && anyIn(n, kidsChannelWords);
  };
  var ageTable = {
    'G': 0, 'TV-Y': 0, 'TV-G': 0, 'AL': 0, 'U': 0, 'ALL': 0, 'APPROVED': 0, 'PASSED': 0, 'TV-Y7': 7, 'TV-Y7-FV': 7, 'PG': 9,
    'TV-PG': 10, 'UC': 0, 'PG-13': 13, 'TV-14': 14, '12A': 12, 'M': 15, 'MA15+': 15, 'MA 15+': 15, 'R': 17, 'TV-MA': 17,
    'NC-17': 18, 'X': 18, 'R18+': 18, 'R 18+': 18, '18': 18, 'BTL': 0, 'TP': 0, 'L': 0, 'ATP': 0, 'KT': 0
  };
  PC.minimumAge = function (rated) {
    if (rated == null) return null;
    var r = String(rated).toUpperCase().trim();
    if (!r || r === 'N/A' || r === 'NR' || r === 'NOT RATED' || r === 'UNRATED' || r === 'NOT_RATED') return null;
    if (B.has(ageTable, r)) return ageTable[r];
    var m = /\d{1,2}/.exec(r);
    if (!m) return null;
    var n = parseInt(m[0], 10);
    return n <= 21 ? n : null;
  };
  PC.isAdultGenre = function (genre) {
    if (!genre) return false;
    var parts = String(genre).toLowerCase().split(',').map(function (x) { return x.trim(); });
    return ['horror', 'thriller', 'crime', 'war'].some(function (w) { return parts.indexOf(w) >= 0; });
  };
  PC.isKidsGenre = function (genre) {
    var g = String(genre || '').toLowerCase();
    return g.indexOf('animation') >= 0 || g.indexOf('family') >= 0;
  };
  /**
   * Mag dit profiel dit zien? (= allowedFor op Android)
   * geen grens → alles; volwassenengroep → nooit; bekende leeftijd → alleen als ≤ grens;
   * onbekend en gewoon profiel → ja; onbekend en streng (kinderprofiel / t/m 12) → alleen kinderinhoud.
   */
  PC.allowedFor = function (rated, group, limit, genre, strict, info) {
    if (limit == null) return true;
    if (PC.isAdultGroup(group)) return false;
    // leeftijd: TMDB (Kijkwijzer eerst, B.ageRatings) en anders de classificatie van de bron
    var age = info && info.age != null ? info.age : PC.minimumAge(rated);
    if (age != null) return age <= limit;
    if (!strict) return true;
    var AR = B.ageRatings;
    if (PC.isAdultGenre(genre) || (AR && AR.isAdultInfo(info))) return false;
    if (PC.isKidsGenre(genre) || (AR && AR.isKidsInfo(info))) return true;
    return PC.isKidsGroup(group);
  };
  /** Ontgrendeld met de pincode van het hoofdprofiel: 30 minuten alles zichtbaar. */
  PC.unlockedUntil = 0;
  PC.isUnlocked = function () { return PC.unlockedUntil > Date.now(); };
  PC.unlock = function () {
    PC.unlockedUntil = Date.now() + 30 * 60000;
    Lib.applyFilters();
    setTimeout(function () { if (!PC.isUnlocked()) Lib.applyFilters(); }, 30 * 60000 + 500);
  };
  PC.lock = function () { PC.unlockedUntil = 0; Lib.applyFilters(); };

  // MARK: filteren (= Playlists.apply)

  function context(srcArg) {
    var p = B.app && B.app.profile;
    var src = srcArg || Lib.source;
    return {
      custom: D.customization(src), playlist: src ? src.id : '',
      ageLimit: D.ageLimit(p), strict: D.strict(p),
      // build 140: kinderprofiel = alleen kindercategorieën (de verborgen categorieën van het account gelden dan niet)
      kids: !!(p && p.kids),
      parentalEnabled: !!B.bool(D.shared('parentalControl', false)),
      autoLockAdult: B.bool(D.shared('parentalAutoLockAdult', true)) !== false,
      lockedGroups: D.lockedGroups(src), unlocked: PC.isUnlocked(),
      // build 128: categorieën uit voor dit profiel (profile.<id>.hiddenCategories, per server)
      hiddenCats: D.hiddenCategoryNames ? D.hiddenCategoryNames(src && src.id) : {},
      // build 171: verborgen zenders (#15) en geblokkeerde titels (#20) van dit profiel, op deze server
      hiddenChannels: B.b171 && D.setList ? B.b171.idsFor(D.setList('hiddenChannels'), src && src.id, null) : {},
      blockedMovies: B.b171 && D.setList ? B.b171.idsFor(D.setList('blockedTitles'), src && src.id, 'movie') : {},
      blockedSeries: B.b171 && D.setList ? B.b171.idsFor(D.setList('blockedTitles'), src && src.id, 'series') : {}
    };
  }
  /** Filter per item (= Playlists.apply): geeft per soort een functie item → gefilterde kopie of null. */
  function makeFilter(ctx) {
    var c = ctx.custom;
    // build 97: groepsnamen van de aanbieder kunnen "constructor", "__proto__" of "toString" zijn: geen prototype
    // en alleen eigen sleutels opzoeken
    function own(o, k) { return o && B.has(o, k) ? o[k] : undefined; }
    var hidden = Object.create(null); (c.hidden || []).forEach(function (h) { hidden[h] = true; });
    var hc = ctx.hiddenCats || {};
    var hch = ctx.hiddenChannels || {}, bm = ctx.blockedMovies || {}, bs = ctx.blockedSeries || {};
    var locked = Object.create(null); (ctx.lockedGroups || []).forEach(function (g) { locked[g] = true; });
    var ageLimit = ctx.unlocked ? null : ctx.ageLimit;
    var kids = !!ctx.kids, kidsLimit = ctx.ageLimit != null ? ctx.ageLimit : 12;
    function isLocked(g) {
      if (!ctx.parentalEnabled || ctx.unlocked) return false;
      if (locked[ctx.playlist + '|' + g]) return true;
      return ctx.autoLockAdult && PC.isAdultGroup(g);
    }
    // build 150: getoonde categorienaam zonder taal-, land- en kwaliteitsaanduidingen (B.catName); dezelfde opgeschoonde
    // naam (hoofdletterongevoelig) = één categorie ("| NL | NETFLIX" + "| MULTI / LINGO | NETFLIX" = "Netflix"). Een eigen
    // naam (hernoemd) blijft zoals hij is. Verbergen, vergrendelen en kinderslot blijven op de naam van de server.
    var gName = Object.create(null), gCanon = Object.create(null);
    function group(g) {
      var key = g == null ? '' : String(g);
      if (key in gName) return gName[key];
      var m = own(c.merged, g) || g;
      var r = own(c.renamed, 'group:' + m);
      if (!r) {
        var n = B.catName(m) || m, f = B.fold(n);
        r = gCanon[f] || (gCanon[f] = n);
      }
      gName[key] = r;
      return r;
    }
    var groupOK = Object.create(null);
    // build 148: waarom iets niet zichtbaar is (diagnose: geleverd naast zichtbaar), per soort
    var stats = { live: hz(), movie: hz(), series: hz() };
    function hz() { return { categories: 0, kids: 0, duplicates: 0, other: 0 }; }
    var why = '';
    function visible(id, g) {
      if (hidden[id]) { why = 'other'; return false; }
      if (!B.has(groupOK, g)) {
        var m = own(c.merged, g) || g;
        // build 128: categorie aan/uit per profiel (hiddenCategories); het oude "group:"-blok van de bron telt niet meer
        groupOK[g] = own(hc, g) || own(hc, m) ? 'categories' : (isLocked(g) || isLocked(m) ? 'other' : '');
      }
      why = groupOK[g];
      return !why;
    }
    function drop(kind, w) { stats[kind][w || 'other']++; return null; }
    var AR = B.ageRatings;
    var CLs0 = B.clang ? B.clang.strip : function (t) { return t; };
    // build 150: daarna dezelfde opschoning als categorieën ("| MULTI / LINGO | Titel", "Titel 4K")
    var CLs = function (t) { var r = CLs0(t); return B.stripTags ? B.stripTags(r) : r; };
    /** build 140: kinderprofiel: categorie van de server (vóór hernoemen/samenvoegen) moet een kindercategorie zijn; een
     *  bekende leeftijd boven de grens = weg, zonder bekende leeftijd mag het (het komt uit een kindercategorie). */
    function kidsOK(x, isShow) {
      if (!PC.isKidsCategory(x.group)) return false;
      var info = AR ? AR.cached(x.title, x.year, isShow) : null;
      var age = info && info.age != null ? info.age : PC.minimumAge(x.rated);
      return age == null || age <= kidsLimit;
    }
    function ageOK(x, isShow) {
      if (kids) return kidsOK(x, isShow);
      if (ageLimit == null) return true;
      return PC.allowedFor(x.rated, x.group, ageLimit, x.genre, ctx.strict, AR ? AR.cached(x.title, x.year, isShow) : null);
    }
    return {
      channel: function (ch) {
        if (hch[ch.id]) return drop('live', 'other');
        if (!visible(ch.id, ch.group)) return drop('live', why);
        // build 140: kinderprofiel: zenders volgen alleen de categorie (de zendernaam telt niet)
        if (kids && !PC.isKidsCategory(ch.group)) return drop('live', 'kids');
        var o = B.assign({}, ch, { group: group(ch.group), name: own(c.renamed, ch.id) || ch.name, rawGroup: ch.group });
        if (!kids && ageLimit != null && !PC.channelAllowedFor(o.name, o.rawGroup, ageLimit, ctx.strict)) return drop('live', 'kids');
        return o;
      },
      movie: function (m) {
        if (bm[m.id]) return drop('movie', 'other');
        if (!visible(m.id, m.group)) return drop('movie', why);
        if (!ageOK(m, false)) return drop('movie', 'kids');
        // taal-tag ("Animal (IT)", "NL | …") niet in de getoonde titel; rawTitle blijft voor TMDB, Trakt en sleutels
        return B.assign({}, m, { group: group(m.group), title: own(c.renamed, m.id) || CLs(m.title), rawTitle: m.title, rawGroup: m.group });
      },
      series: function (x) {
        if (bs[x.id]) return drop('series', 'other');
        if (!visible(x.id, x.group)) return drop('series', why);
        if (!ageOK(x, true)) return drop('series', 'kids');
        return B.assign({}, x, { group: group(x.group), title: own(c.renamed, x.id) || CLs(x.title), rawTitle: x.title, rawGroup: x.group });
      },
      stats: stats,
      needsSort: function () { return !!((c.groupOrder && c.groupOrder.length) || Object.keys(c.channelOrder || {}).length); },
      sortChannels: function (channels, chunked) {
        if (!((c.groupOrder && c.groupOrder.length) || Object.keys(c.channelOrder || {}).length)) return channels;
        var gIndex = Object.create(null); (c.groupOrder || []).forEach(function (g, i) { if (!B.has(gIndex, g)) gIndex[g] = i; });
        // build 150: de volgorde staat op de naam van de server; de zenders hebben de opgeschoonde naam
        (c.groupOrder || []).forEach(function (g, i) { var n = group(g); if (!B.has(gIndex, n)) gIndex[n] = i; });
        var natural = Object.create(null), n = 0;
        channels.forEach(function (ch) { if (!B.has(natural, ch.group)) natural[ch.group] = 10000 + n++; });
        var cIndex = Object.create(null);
        Object.keys(c.channelOrder || {}).forEach(function (g) { (c.channelOrder[g] || []).forEach(function (id, i) { cIndex[id] = i; }); });
        var original = Object.create(null);
        channels.forEach(function (ch, i) { if (!B.has(original, ch.id)) original[ch.id] = 100000 + i; });
        var cmp = function (a, b) {
          var ga = B.has(gIndex, a.group) ? gIndex[a.group] : natural[a.group];
          var gb = B.has(gIndex, b.group) ? gIndex[b.group] : natural[b.group];
          if (ga !== gb) return ga - gb;
          var ia = B.has(cIndex, a.id) ? cIndex[a.id] : original[a.id];
          var ib = B.has(cIndex, b.id) ? cIndex[b.id] : original[b.id];
          return ia - ib;
        };
        // build 148: grote lijsten in stukjes (B.sortChunked, zelfde volgorde: stabiel)
        if (chunked) return B.sortChunked(channels, cmp);
        return channels.sort(cmp);
      }
    };
  }
  /** build 128: filterregels van een andere server (kinderslot, leeftijd, verborgen categorieën van die server). */
  Lib.contextFor = function (src) { return context(src); };
  /** In één keer filteren (tests en kleine bibliotheken). */
  Lib.apply = function (raw, ctx) {
    var f = makeFilter(ctx);
    function run(list, fn) { var out = []; for (var i = 0; i < list.length; i++) { var o = fn(list[i]); if (o) out.push(o); } return out; }
    var out = { channels: f.sortChannels(run(raw.channels, f.channel)), movies: run(raw.movies, f.movie), series: run(raw.series, f.series), epg: raw.epg || {} };
    out.stats = statsOf(raw, out, f.stats);
    return out;
  };
  /** In stukjes filteren (grote bibliotheken): de afstandsbediening blijft reageren. */
  Lib.applyChunked = function (raw, ctx) {
    var f = makeFilter(ctx);
    var out = { channels: [], movies: [], series: [], epg: raw.epg || {} };
    var job = null, cancelled = false;
    function run(list, fn, target) {
      if (cancelled) return Promise.reject(new Error('cancelled'));
      job = B.chunked(list, function (x) { var o = fn(x); if (o) target.push(o); });
      return job;
    }
    var p = run(raw.channels, f.channel, out.channels)
      .then(function () { return run(raw.movies, f.movie, out.movies); })
      .then(function () { return run(raw.series, f.series, out.series); })
      .then(function () {
        if (cancelled) throw new Error('cancelled');
        if (!f.needsSort()) return out.channels;
        job = f.sortChannels(out.channels, true);
        return job;
      })
      .then(function (chs) { out.channels = chs; out.stats = statsOf(raw, out, f.stats); return out; });
    p.cancel = function () { cancelled = true; if (job && job.cancel) job.cancel(); };
    return p;
  };

  /** build 148: per soort geleverd, zichtbaar en waarom de rest verborgen is (diagnose-schema 3, fetch[].hidden). */
  function statsOf(raw, out, hid) {
    // build 149: items uit verborgen categorieën die niet zijn ingelezen (raw.skipped) tellen mee als geleverd + verborgen
    function one(k, rl, ol) {
      var sk = skippedCount(raw, k), h = B.assign({}, hid[k]);
      h.categories = (h.categories || 0) + sk;
      return { delivered: (rl || []).length + sk, visible: (ol || []).length, hidden: h };
    }
    return { live: one('live', raw.channels, out.channels), movie: one('movie', raw.movies, out.movies), series: one('series', raw.series, out.series) };
  }
  /** build 149: aantal niet ingelezen items (verborgen categorieën) van een soort (live, movie, series). */
  function skippedCount(raw, k) {
    var m = raw && raw.skipped && raw.skipped[k], n = 0;
    if (m) for (var g in m) if (B.has(m, g)) n += m[g] || 0;
    return n;
  }
  Lib.skippedCount = skippedCount;
  /** build 149: welke categorieën verborgen zijn voor het ophalen (null = niets overslaan, zoals bij een kinderprofiel). */
  function hiddenTest(ctx) {
    if (!ctx || ctx.kids) return null;
    var hc = ctx.hiddenCats || {}, merged = (ctx.custom && ctx.custom.merged) || {};
    if (!Object.keys(hc).length) return null;
    return function (g) { var m = B.has(merged, g) ? merged[g] : g; return !!((B.has(hc, g) && hc[g]) || (B.has(hc, m) && hc[m])); };
  }
  Lib.hiddenTest = hiddenTest;
  /** build 149: is een niet ingelezen categorie nu wél zichtbaar (aangezet, ander profiel)? Dan opnieuw ophalen. */
  Lib.needsRefetch = function (raw, ctx) {
    if (!raw || !raw.skipped) return false;
    var t = hiddenTest(ctx);
    return ['live', 'movie', 'series'].some(function (k) {
      var m = raw.skipped[k] || {};
      return Object.keys(m).some(function (g) { return m[g] > 0 && !(t && t(g)); });
    });
  };
  var refetchRaw = null;
  /** Telt op bij elke nieuwe gefilterde bibliotheek; afgeleide lijsten (collecties, top 10, groepen) worden per versie gecachet. */
  Lib.version = 0;
  var memo = {};
  Lib.memo = function (key, fn) {
    var m = memo[key];
    if (m && m.v === Lib.version) return m.r;
    var r = fn();
    memo[key] = { v: Lib.version, r: r };
    return r;
  };
  var applyJob = null, lastRaw = null, lastCtx = null, ageVersion = 0;
  B.on('ageRatings', function () { ageVersion++; });
  /**
   * Opnieuw filteren; grote bibliotheken in stukjes, kleine meteen. Daarna het event 'library'.
   * Niets veranderd (zelfde bibliotheek, zelfde instellingen, geen nieuwe leeftijden)? Dan niets doen:
   * zo tekent de heartbeat niet elke 5 minuten alle schermen opnieuw.
   */
  Lib.applyFilters = function (force, tr) {
    var raw = Lib.raw, ctx = context();
    var key = JSON.stringify(ctx) + '|' + ageVersion;
    if (!force && raw === lastRaw && key === lastCtx && !applyJob) return Promise.resolve();
    lastRaw = raw; lastCtx = key;
    // build 149: een verborgen categorie (niet ingelezen) staat weer aan: deze server opnieuw ophalen
    if (Lib.source && refetchRaw !== raw && !Lib.loading && Lib.needsRefetch(raw, ctx)) {
      refetchRaw = raw;
      var rsrc = Lib.source;
      setTimeout(function () { if (Lib.source === rsrc && Lib.raw === raw) Lib.refresh(rsrc); }, 0);
    }
    // build 149: wordt een lopende ronde (met fasen voor de diagnose) ingehaald, dan meet de nieuwe ronde verder
    var prevWrap = applyJob;
    if (applyJob) { applyJob.cancel(); applyJob = null; }
    if (!tr && prevWrap && prevWrap.tr) tr = prevWrap.tr;
    var size = raw.channels.length + raw.movies.length + raw.series.length;
    if (size < SMALL) {
      var ta = Date.now(), small = Lib.apply(raw, ctx);
      if (tr) tr.add('apply', Date.now() - ta);
      ta = Date.now(); finishApply(small);
      if (tr) tr.add('index', Date.now() - ta);
      return Promise.resolve();
    }
    // build 147: grote bibliotheek: filteren, indexen en de afgeleide lijsten (Top 10, Voor jou, categorieën) elk in
    // stukjes, als taak "catalogus filteren"; de schermen krijgen pas het eindresultaat (event 'library')
    var tid = B.task.begin('catalog_filter');
    var job = applyJob = Lib.applyChunked(raw, ctx);
    var cancelled = false, out = 'cancelled';
    var tApply = Date.now();
    var p = job.then(function (lib) {
      if (tr) tr.add('apply', Date.now() - tApply);
      if (applyJob !== wrap || cancelled) return;
      var ix = indexChunked(lib);
      return (tr ? tr.time('index', ix) : ix).then(function () {
        if (applyJob !== wrap || cancelled) return;
        Lib.lib = lib;
        Lib.version++;
        memo = {};
        return warmDerived().then(function () {
          if (applyJob !== wrap || cancelled) return;
          applyJob = null;
          out = 'ok';
          B.emit('library');
        });
      });
    }, function () { if (tr && cancelled) tr.add('apply', Date.now() - tApply); }).then(function () { B.task.end(tid); return out === 'cancelled' && wrap.next ? wrap.next : out; }, function () { B.task.end(tid); return out; });
    var wrap = { tr: tr, next: null, cancel: function () { cancelled = true; job.cancel(); } };
    if (prevWrap) prevWrap.next = p;
    applyJob = wrap;
    return p;
  };
  /** Kleiner dan dit (items) = in één keer filteren (~ enkele ms); groter = in stukjes. */
  var SMALL = 4000;
  function finishApply(lib) {
    Lib.lib = lib;
    buildIndexes();
    Lib.version++;
    memo = {};
    B.emit('library');
  }
  /**
   * build 147: afgeleide lijsten vooraf uitrekenen, elk in een eigen macrotaak, zodat het eerste tekenen van Home
   * (event 'library') ze uit Lib.memo haalt in plaats van 10k titels te sorteren. Andere modules melden zich aan met
   * Lib.warmers.push(function () { … }) (mag een Promise geven).
   */
  Lib.warmers = [];
  function warmDerived() {
    var steps = [
      function () { Lib.top10(Lib.lib.movies); }, function () { Lib.top10(Lib.lib.series); },
      function () { Lib.recent(Lib.lib.movies); }, function () { Lib.recent(Lib.lib.series); }
    ].concat(Lib.warmers.map(function (w) { return function () { return w(); }; }));
    return B.steps(steps);
  }
  /** Indexen (groepen, byId) in stukjes op een nieuwe bibliotheek, vóór die actief wordt. */
  function indexChunked(l) {
    var cg = [], mg = [], sg = [], seen = [Object.create(null), Object.create(null), Object.create(null)];
    l.byId = Object.create(null);
    function each(list, type, groups, si) {
      return B.chunked(list, function (x) {
        if (!seen[si][x.group]) { seen[si][x.group] = true; groups.push(x.group); }
        l.byId[x.id] = { type: type, item: x };
      });
    }
    return each(l.channels, 'channel', cg, 0).then(function () { return each(l.movies, 'movie', mg, 1); })
      .then(function () { return each(l.series, 'series', sg, 2); })
      .then(function () { l.channelGroups = cg; l.movieGroups = mg; l.seriesGroups = sg; });
  }

  function groupsOf(list) {
    var seen = Object.create(null), out = []; // build 97: geen prototype (groep "constructor")
    list.forEach(function (x) { if (!seen[x.group]) { seen[x.group] = true; out.push(x.group); } });
    return out;
  }
  /** Items per groep (één keer per versie, in plaats van de hele lijst te filteren per categorierij). */
  Lib.byGroup = function (type) {
    return Lib.memo('byGroup:' + type, function () {
      var list = type === 'movie' ? Lib.lib.movies : type === 'series' ? Lib.lib.series : Lib.lib.channels;
      // build 97: zonder prototype, zodat m["constructor"] of m["__proto__"] gewoon een groep is
      var m = Object.create(null), raws = Object.create(null), i, x, g;
      for (i = 0; i < list.length; i++) {
        x = list[i]; g = x.group;
        (m[g] = m[g] || []).push(x);
        // build 150: welke categorieën van de server in deze (samengevoegde) categorie zitten
        var rg = x.rawGroup != null ? x.rawGroup : g, rr = raws[g] || (raws[g] = []);
        if (rr[rr.length - 1] !== rg && rr.indexOf(rg) < 0) rr.push(rg);
      }
      // build 150: samengevoegd uit meer categorieën: dezelfde titel maar één keer (films en series)
      if (type !== 'channel') for (g in m) if (raws[g].length > 1) m[g] = dedupe(m[g], type === 'series');
      // oude namen (deeplinks, eigen collecties, andere apps) wijzen naar de samengevoegde categorie; niet opsombaar
      for (g in raws) raws[g].forEach(function (r) {
        if (r === g || B.has(m, r)) return;
        try { Object.defineProperty(m, r, { value: m[g], enumerable: false, configurable: true }); } catch (e) { /* eigen naam */ }
        var n = B.catName(r);
        if (n !== g && !B.has(m, n)) try { Object.defineProperty(m, n, { value: m[g], enumerable: false, configurable: true }); } catch (e) { /* */ }
      });
      memo['groupRaw:' + type] = { v: Lib.version, r: raws };
      return m;
    });
  };
  /** build 150: categorieën van de server in een (samengevoegde) categorie (namen zoals de server ze levert). */
  Lib.groupSources = function (type, g) {
    Lib.byGroup(type);
    var m = memo['groupRaw:' + type];
    return (m && m.r && B.has(m.r, g) && m.r[g]) || [g];
  };
  /** build 150: taal-/landchips van een samengevoegde categorie ("NL", "Multi"). */
  Lib.groupTags = function (type, g) {
    var out = [];
    Lib.groupSources(type, g).forEach(function (r) { B.catClean(r).tags.forEach(function (t) { if (out.indexOf(t) < 0) out.push(t); }); });
    return out;
  };
  /** Sleutel om dezelfde titel te herkennen: TMDB-id, anders genormaliseerde titel + jaar. */
  Lib.dupKey = function (x) {
    var t = B.int(x.tmdb != null ? x.tmdb : (x.tmdbID != null ? x.tmdbID : x.tmdbId));
    if (t) return 't' + t;
    var p = B.parseTitle(x.rawTitle || x.title);
    return 'n' + B.fold(p.title).replace(/[^a-z0-9\u00c0-\uffff]+/g, '') + '|' + (x.year || p.year || '');
  };
  /** Ontdubbelen; bij twee bronnen wint die in de audio- of app-taal van de gebruiker (anders de eerste). */
  function dedupe(list, isShow) {
    var CL = B.clang, pref = '';
    try { pref = (CL && CL.preferredAudio && CL.preferredAudio()) || B.lang || ''; } catch (e) { pref = B.lang || ''; }
    pref = String(pref).toLowerCase().slice(0, 2);
    var langMemo = Object.create(null);
    function langOf(x) {
      var rg = x.rawGroup || '';
      if (!(rg in langMemo)) { var c = CL && CL.fromCategory ? CL.fromCategory(rg) : null; langMemo[rg] = c && c.a ? c.a : ''; }
      return langMemo[rg];
    }
    var at = Object.create(null), out = [];
    for (var i = 0; i < list.length; i++) {
      var x = list[i], k = Lib.dupKey(x);
      if (!(k in at)) { at[k] = out.length; out.push(x); continue; }
      var j = at[k];
      if (pref && langOf(out[j]) !== pref && langOf(x) === pref) out[j] = x;
    }
    return out;
  }
  function buildIndexes() {
    var l = Lib.lib;
    l.channelGroups = groupsOf(l.channels);
    l.movieGroups = groupsOf(l.movies);
    l.seriesGroups = groupsOf(l.series);
    l.byId = Object.create(null); // build 97
    l.channels.forEach(function (x) { l.byId[x.id] = { type: 'channel', item: x }; });
    l.movies.forEach(function (x) { l.byId[x.id] = { type: 'movie', item: x }; });    l.series.forEach(function (x) { l.byId[x.id] = { type: 'series', item: x }; });
  }

  // MARK: tv-gids

  /** Programma's van een zender (gesorteerd op start). De sleutel wordt per zender één keer bepaald. */
  Lib.epgFor = function (ch) {
    // build 231: de ene BingrTV-zender heeft een nagebootste tijdlijn (alle video's, oud naar nieuw)
    if (ch && ch._btvGuide && B.b226ui) { var bp = B.b226ui.guidePrograms(ch); if (bp) return bp; }
    // build 128: zender van een andere server: zijn gids uit de cache (als die er is)
    // build 129: een item dat nog _src van de inmiddels actieve server draagt, gebruikt gewoon de actieve gids
    var e = ch && ch._src && B.xs && !B.xs.isActive(ch._src.id) ? B.xs.epgOf(ch._src.id) : (Lib.raw.epg || {});
    var k = ch._ek || (ch._ek = String(ch.epgID || ch.id).toLowerCase());
    return e[k] || e[String(ch.id).toLowerCase()] || [];
  };
  /** Nu en straks via binair zoeken (geen lineaire lus per rij tijdens het scrollen). */
  Lib.nowNext = function (ch, at) {
    var list = Lib.epgFor(ch), now = at || Date.now();
    if (!list.length) return { now: null, next: null };
    var i = B.bsearchStart(list, now);
    if (i >= 0 && now < list[i].end) return { now: list[i], next: list[i + 1] || null };
    return { now: null, next: list[i + 1] || null };
  };
  /** Programma's die het venster [from, to) raken (binair zoeken + korte lus). */
  Lib.programsBetween = function (ch, from, to) {
    var list = Lib.epgFor(ch);
    if (!list.length) return [];
    var i = Math.max(0, B.bsearchStart(list, from));
    var out = [];
    for (; i < list.length && list[i].start < to; i++) if (list[i].end > from) out.push(list[i]);
    return out;
  };

  // MARK: terugkijken (catch-up / timeshift)

  /** Kan dit programma teruggekeken worden? (afgelopen of bezig, binnen catchupDays, Xtream of MAC-portal) */
  // build 128: zender van een andere (niet-actieve) server: terugkijken via die server (eigen inloggegevens en gids)
  function catchSrc(ch) { return (ch && ch._src) || Lib.source; }
  function isOther(src) { return !!(src && Lib.source && String(src.id).toLowerCase() !== String(Lib.source.id).toLowerCase()); }
  var catchStalkers = {};
  // build 194: heeft de zender geen terugkijken, dan een eenduidig dezelfde zender mét terugkijken op dezelfde server
  // (zelfde epg-id, anders dezelfde naam zonder HD/UHD/FHD/4K/[Catch-up]); live blijft op de eigen zender.
  var twinHolders = {};
  function serverChannels(src) {
    if (isOther(src)) { var cat = B.xs ? B.xs.catalog(src.id) : null; return cat && cat.raw ? cat.raw.channels : null; }
    return Lib.raw ? Lib.raw.channels : null;
  }
  function twinIndexFor(src) {
    var list = serverChannels(src);
    if (!list) return null;
    var k = isOther(src) ? String(src.id).toLowerCase() : '*', h = twinHolders[k] || (twinHolders[k] = {});
    if (h.list !== list || !h.idx) { h.list = list; h.idx = B.b194.twinIndex(list); }
    return h.idx;
  }
  /** De zender waarvan het terugkijken geldt: de zender zelf, of zijn tweeling; anders de zender zelf. */
  Lib.catchupChannel = function (ch) {
    if (!ch || ch.catchupDays > 0 || ch._btv) return ch;
    var src = catchSrc(ch);
    if (!src || !B.b194) return ch;
    var t = B.b194.twin(ch, twinIndexFor(src));
    if (!t) return ch;
    // een zender uit de ruwe lijst van een andere server heeft geen _src: meegeven (op een kopie)
    if (isOther(src) && !t._src) { var c = {}; for (var k in t) if (Object.prototype.hasOwnProperty.call(t, k)) c[k] = t[k]; c._src = src; return c; }
    return t;
  };
  Lib.canCatchup = function (ch, p) {
    ch = Lib.catchupChannel(ch);
    var src = catchSrc(ch);
    if (!ch || !p || !(ch.catchupDays > 0) || !src) return false;
    var kind = src.kind;
    // build 178: ook M3U (catchup-type/-source of een Xtream-achtige stream-URL)
    if (kind !== 'Xtream Codes' && kind !== 'Stalker / MAC-portal' && kind !== 'M3U / M3U8') return false;
    var now = Date.now();
    if (p.start <= now && now < p.end) return true;   // lopend programma: vanaf het begin
    // build 178: voorbij en volgens de server (has_archive) of binnen de termijn van de zender
    return B.b178.replayable(p.start, p.end, now, ch.catchupDays, p.archive == null ? null : p.archive);
  };
  /** Afspeel-URL voor terugkijken, met de terugkijk-correctie van de zender (catchupOffsets, minuten). */
  Lib.catchupURL = function (ch, p) {
    ch = Lib.catchupChannel(ch);
    var src = catchSrc(ch), other = isOther(src);
    if (!Lib.canCatchup(ch, p)) return Promise.resolve(null);
    var raw = null;
    var cat = other && B.xs ? B.xs.catalog(src.id) : null;
    var pool = other ? (cat ? cat.raw.channels : []) : Lib.raw.channels;
    for (var i = 0; i < pool.length; i++) if (pool[i].id === ch.id) { raw = pool[i]; break; }
    raw = raw || ch;
    var shift = D.catchupOffset(D.sourceById(src.id) || src, ch.id) * 60000;
    var start = p.start + shift, end = Math.min(p.end, Date.now()) + shift;
    if (p.end > Date.now()) end = p.end + shift;
    if (src.kind === 'Xtream Codes') return Promise.resolve(new P.Xtream(src, D.secret(src, 'password')).catchupURL(raw, start, end));
    if (src.kind === 'M3U / M3U8') {   // build 178
      var su = raw.streamURL || ch.streamURL || '', xp = B.b178.xtreamParts(su);
      var tz = xp ? P.serverTZ.get(xp.server, xp.user) : null;
      return Promise.resolve(B.b178.m3uURL(su, raw.catchupType || ch.catchupType, raw.catchupSource || ch.catchupSource, start, end, Date.now(), tz || undefined));
    }
    var st;
    if (other) { var lk = String(src.id).toLowerCase(); st = catchStalkers[lk] || (catchStalkers[lk] = new P.Stalker(src)); }
    else { st = Lib.stalker || new P.Stalker(src); Lib.stalker = st; }
    return st.archiveLink(raw, start, end).catch(function () { return null; });
  };

  /**
   * Build 178: de gids met archief van één zender (Xtream get_simple_data_table, met has_archive), 20 minuten in het
   * geheugen. Andere soorten servers of zonder terugkijken: [].
   */
  var archiveCache = {};
  Lib.archiveEPG = function (ch) {
    ch = Lib.catchupChannel(ch);
    var src = catchSrc(ch);
    if (!ch || !(ch.catchupDays > 0) || !src || src.kind !== 'Xtream Codes') return Promise.resolve([]);
    var k = String(src.id).toLowerCase() + '|' + ch.id, hit = archiveCache[k];
    if (hit && Date.now() - hit.at < 1200000) return hit.p;
    if (Object.keys(archiveCache).length > 300) archiveCache = {};
    var pr = new P.Xtream(src, D.secret(src, 'password')).archiveEPG(ch).catch(function () { return []; });
    archiveCache[k] = { at: Date.now(), p: pr };
    return pr;
  };

  // MARK: laden en cachen

  // build 146: geen eigen verversen op tijd meer (was 4 uur): de gids volgt "Servers laden bij openen" (Nu bijwerken,
  // Altijd, of Servers vernieuwen). Zonder force alleen de bewaarde gids.
  /** Gewenste gidskanalen met per kanaal de ondergrens: zenders met terugkijken tot 3 dagen terug, de rest 3 uur. */
  function wantedEpg(lib) {
    var w = {}, now = Date.now();
    var tIdx = B.b194 ? B.b194.twinIndex(lib.channels) : null;
    lib.channels.forEach(function (c) {
      if (!c.epgID) return;
      var k = String(c.epgID).toLowerCase();
      // build 194: een zender zonder terugkijken met een tweeling mét terugkijken krijgt dezelfde gidsgeschiedenis
      var tw = c.catchupDays > 0 || !tIdx ? null : B.b194.twin(c, tIdx);
      // build 178: zenders met terugkijken tot hun termijn terug (hooguit 14 dagen; was 3)
      var cd = c.catchupDays > 0 ? c.catchupDays : (tw ? tw.catchupDays : 0);
      var low = cd > 0 ? now - Math.min(B.b178.MAX_BACK, cd) * 86400000 : now - 3 * 3600000;
      w[k] = B.has(w, k) ? Math.min(w[k], low) : low;
    });
    return w;
  }
  // build 148: elk bijwerken met fasen (B.diag.update): fetch en parse hier; index, apply en save bij wie de lijst gebruikt
  // (Lib.refresh, xs.js). De tracker hangt onzichtbaar aan de lijst (lib._upd, niet bewaard).
  // build 225: check = er staat al een bewaarde catalogus van deze server; dan wordt de vorige vingerafdruk meegegeven en
  // levert een gelijke download {unchanged: true} op (niets verwerkt, niets om te bewaren of te tekenen).
  function fetchLibrary(src, check) {
    var tr = B.diag && B.diag.update ? B.diag.update(src) : null;
    var prevP = check && B.b225 && src.kind === 'Xtream Codes' ? B.b225.load(src.id) : Promise.resolve(null);
    return prevP.then(function (prev) { return fetchLibraryNow(src, tr, prev); }).then(function (lib) {
      if (lib.unchanged) { noteUnchanged(src); if (tr) tr.end('ok'); return lib; }
      noteFetch(src, lib, null);
      if (tr) { tr.close(); try { Object.defineProperty(lib, '_upd', { value: tr, enumerable: false, configurable: true }); } catch (e) { /* stil */ } }
      return lib;
    }, function (e) { noteFetch(src, null, e); if (tr) tr.end('failed'); throw e; });
  }
  function fetchLibraryNow(src, tr, prev) {
    var phase = function (c) { if (tr) tr.phase(c); };
    var kind = src.kind;
    var pw = D.secret(src, 'password');
    if (kind === 'M3U / M3U8') {
      var u = P.urlValue(src.m3uURL);
      if (!u) return Promise.reject(new Error(L('Invalid URL')));
      return B.getText(u, null, 180000).then(function (text) {
        phase('parse');
        // build 128: gids-URL uit de kop lezen vóór de tekst wordt vrijgegeven (anders faalde een M3U zonder eigen gids-URL)
        var epgURL = P.urlValue(src.epgURL) || P.m3uEpgURL(text);
        // build 147: in stukjes (een lijst met tienduizenden regels hield de hoofdthread vast)
        return P.m3uLibraryAsync(text, src.id).then(function (lib) { lib.epgURL = epgURL; return lib; });
      });
    }
    if (kind === 'Xtream Codes') {
      var x = new P.Xtream(src, pw);
      return x.authenticate().then(function () { return x.library({ onPhase: phase, prev: prev, hidden: hiddenTest(context(src)), onLateSeries: function (se, st, sk) { lateSeries(src, se, st, sk); } }); }).then(function (lib) {
        lib.epgURL = P.urlValue(src.epgURL) || x.xmltvURL();
        return lib;
      });
    }
    if (kind === 'Stalker / MAC-portal') {
      var st = new P.Stalker(src);
      // build 130: alleen voor de actieve server; een andere server (xs.js) mag de portal van de actieve niet vervangen
      if (Lib.source && String(Lib.source.id).toLowerCase() === String(src.id).toLowerCase()) Lib.stalker = st;
      return st.connect().then(function () { return st.library(); }).then(function (lib) {
        phase('parse');
        lib.epgURL = P.urlValue(src.epgURL);
        return lib;
      });
    }
    // build 179 (#16): WebDAV (alleen als de server browsers toelaat)
    if (kind === 'WebDAV' && B.webdav) return B.webdav.library(src).then(function (lib) { phase('parse'); return lib; });
    if (B.media.isMediaServer(kind)) {
      return B.media.library(src, {
        // Plex vond een nieuw serveradres: bewaren in het account (secrets.session), zoals de andere apps
        onSession: function (ns) {
          var sec = { session: B.media.sessionString(ns) };
          D.saveSource({ id: src.id, serverURL: ns.serverURI, secrets: sec }).catch(B.noop);
        }
      }).then(function (lib) { phase('parse'); lib.epgURL = P.urlValue(src.epgURL); return lib; });
    }
    return Promise.reject(new Error(L('This kind of server is not supported in the browser yet.')));
  }
  /**
   * build 147 (diagnose, schema 2 `fetch`): per server en soort wat het laatste ophalen gaf: ok (met aantal), empty
   * (de provider leverde niets), failed (korte foutcode, nooit een adres). "Alles verborgen" rekent diag.js uit met de
   * gefilterde weergave. Bewaard per server-id in de lokale opslag (diag.fetch), alleen aantallen en codes.
   */
  Lib.fetchStatus = B.store.get('diag.fetch', {}) || {};
  function noteFetch(src, lib, err) {
    var lid = String(src.id).toLowerCase(), f;
    if (lib) {
      f = lib.fetch || {};
      ['live', 'movie', 'series'].forEach(function (k) {
        if (f[k]) return;
        var n = (k === 'live' ? lib.channels : k === 'movie' ? lib.movies : lib.series || []).length;
        f[k] = { status: n ? 'ok' : 'empty', count: n };
      });
    } else {
      var code = P.errCode ? P.errCode(err) : 'error';
      if (code === 'error' && err && /sign in|inloggen/i.test(String(err.message || ''))) code = 'auth';
      f = { live: { status: 'failed', count: 0, error: code }, movie: { status: 'failed', count: 0, error: code }, series: { status: 'failed', count: 0, error: code } };
    }
    Lib.fetchStatus[lid] = { at: Date.now(), kinds: f };
    B.store.set('diag.fetch', Lib.fetchStatus);
    if (lib) Lib.noteCatchup(src.id, lib.channels);   // build 178
  }
  /** Build 178: diagnose: per server [zenders met terugkijken, tot dagen] (geen namen of adressen) */
  Lib.catchupSummary = B.store.get('diag.catchup', {}) || {};
  Lib.noteCatchup = function (id, channels) {
    var v = B.b178.summary((channels || []).map(function (c) { return c && c.catchupDays || 0; }));
    // build 194: hoeveel zenders zonder terugkijken er via een tweelingzender terugkijken (alleen aantal)
    var tIdx = B.b194 ? B.b194.twinIndex(channels) : null, tw = 0;
    (channels || []).forEach(function (c) { if (tIdx && c && !(c.catchupDays > 0) && B.b194.twin(c, tIdx)) tw++; });
    v = [v[0], v[1], tw];
    var lid = String(id).toLowerCase(), cur = Lib.catchupSummary[lid];
    if (cur && cur[0] === v[0] && cur[1] === v[1] && cur[2] === v[2]) return;
    Lib.catchupSummary[lid] = v;
    B.store.set('diag.catchup', Lib.catchupSummary);
  };
  /** build 225: gelijke download: de uitkomst per soort blijft zoals ze was, alleen het tijdstip van het ophalen wordt bijgewerkt. */
  function noteUnchanged(src) {
    var rec = Lib.fetchStatus[String(src.id).toLowerCase()];
    if (!rec) return;
    rec.at = Date.now();
    B.store.set('diag.fetch', Lib.fetchStatus);
  }
  Lib.noteFetch = noteFetch;
  /** Series die na de rest binnenkwamen (Xtream, trage provider): in de bibliotheek, de cache en de diagnose. */
  function lateSeries(src, series, st, sk) {
    var lid = String(src.id).toLowerCase();
    var rec = Lib.fetchStatus[lid];
    if (rec && rec.kinds) { rec.kinds.series = st; B.store.set('diag.fetch', Lib.fetchStatus); }
    if (!(Lib.source && String(Lib.source.id).toLowerCase() === lid) || !series.length) return;
    Lib.raw.series = series;
    if (sk) { Lib.raw.skipped = Lib.raw.skipped || {}; Lib.raw.skipped.series = sk; }
    if (B.b225) B.b225.drop(src.id);   // build 225: de catalogus is veranderd zonder nieuwe vingerafdruk
    B.idb.setBig('lib:' + src.id, { at: Date.now(), lib: Lib.raw }, 'lib', 'arrays');
    Lib.applyFilters(true);
  }
  /** build 128: gids van een server (cache in IndexedDB, anders XMLTV); ook voor andere servers (xs.js). */
  Lib.fetchEpg = function (src, lib, force) {
    if (!lib || !lib.epgURL || B.media.isMediaServer(src.kind)) return Promise.resolve(null);
    // build 147: de gids staat in stukken in IndexedDB (B.idb.getBig/setBig)
    return (force ? B.idb.getMeta('epg:' + src.id) : B.idb.getBig('epg:' + src.id)).then(function (c) {
      if (!force) return c ? c.epg : null;
      return P.loadXMLTV(lib.epgURL, wantedEpg(lib)).then(function (epg) {
        if (Object.keys(epg).length) { B.idb.setBig('epg:' + src.id, { at: Date.now(), epg: epg }, 'epg', 'keys'); return epg; }
        if (c && !c.epg) return B.idb.getBig('epg:' + src.id).then(function (o) { return o && o.epg ? o.epg : {}; });
        return Object.keys(epg).length ? epg : (c ? c.epg : {});
      });
    });
  };
  // MARK: build 146: tv-gids verlopen (geen programma's meer voor nu of de komende uren)

  /** Loopt de gids van de actieve server leeg? (er is een gids, maar niets meer dat over 2 uur nog loopt) */
  Lib.epgExpired = function () {
    var epg = Lib.raw && Lib.raw.epg, src = Lib.source;
    if (!src || !epg || B.media.isMediaServer(src.kind)) return false;
    var keys = Object.keys(epg);
    if (!keys.length) return false;
    var horizon = Date.now() + 2 * 3600000, any = false;
    for (var i = 0; i < keys.length; i++) {
      var list = epg[keys[i]];
      if (!list || !list.length) continue;
      any = true;
      if ((list[list.length - 1].end || 0) > horizon) return false;
    }
    return any;
  };
  var epgNote = null, epgNoteFor = null;
  function hideEpgNote() { if (epgNote) { epgNote.remove(); epgNote = null; } }
  /** Kleine melding onderin (niet blokkerend) met Bijwerken; één keer per server tot de gids verandert. */
  Lib.checkEpgExpired = function () {
    var U = B.ui, app = B.app;
    if (!U || !app || !app.profile || app.profile.kids || !Lib.source) { hideEpgNote(); return; }
    if (B.xs && B.xs.refreshing && B.xs.refreshing()) return;
    if (!Lib.epgExpired()) { hideEpgNote(); epgNoteFor = null; return; }
    var key = String(Lib.source.id).toLowerCase();
    if (epgNote || epgNoteFor === key) return;
    epgNoteFor = key;
    var h = U.h, L = B.L;
    var upd = U.button(L('Update'), function () { hideEpgNote(); if (B.xs) B.xs.refreshAll(); else Lib.select(Lib.source, true); }, { primary: true, cls: 'small', icon: 'refresh' });
    var x = U.button('', function () { hideEpgNote(); }, { cls: 'small', icon: 'close', title: L('Close') });
    epgNote = h('div.epg-note', { role: 'status' }, [U.icon('guide', 'epg-note-ic'), h('span', L('The TV guide has expired. Update your servers.')), upd, x]);
    document.body.appendChild(epgNote);
  };
  B.on('epg', function () { epgNoteFor = null; setTimeout(Lib.checkEpgExpired, 500); });
  B.on('library', function () { setTimeout(Lib.checkEpgExpired, 1500); });
  setInterval(function () { if (!document.hidden) Lib.checkEpgExpired(); }, 10 * 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(Lib.checkEpgExpired, 1000); });
  B.on('signedOut', hideEpgNote);

  function loadEpg(src, lib, force) {
    if (!lib.epgURL) return Promise.resolve();
    if (B.media.isMediaServer(src.kind)) return Promise.resolve();
    return Lib.fetchEpg(src, lib, force).then(function (epg) {
      if (Lib.source && Lib.source.id === src.id && epg) { Lib.raw.epg = epg; Lib.lib.epg = epg; B.emit('epg'); }
    }).catch(B.noop);
  }

  // MARK: build 140: wanneer zag deze browser een titel voor het eerst ("Nieuw op Bingr" zonder datum van de provider)

  /**
   * Per server in IndexedDB `seen:<id>` = {base, ids: {item-id: ms}}: base = eerste keer dat de catalogus binnenkwam (wat
   * er toen al stond heeft geen eigen tijd), ids = titels die er daarna bij kwamen (verschil met de vorige catalogus).
   * Hooguit 3000 per server (de nieuwste). Alleen lokaal.
   */
  var seenMem = {}, seenAsk = {}, SEEN_MAX = 3000;
  Lib.seenVersion = 0;
  function titleIds(raw) {
    var m = Object.create(null);
    if (!raw) return m;
    (raw.movies || []).forEach(function (x) { m[x.id] = 1; });
    (raw.series || []).forEach(function (x) { m[x.id] = 1; });
    return m;
  }
  Lib.noteSeen = function (src, oldRaw, newRaw) {
    if (!src || !newRaw) return Promise.resolve();
    var lid = String(src.id).toLowerCase(), key = 'seen:' + src.id;
    var hadOld = !!(oldRaw && ((oldRaw.movies || []).length + (oldRaw.series || []).length));
    return B.idb.get(key).then(function (rec) {
      var now = Date.now();
      rec = rec && rec.ids ? rec : null;
      if (!rec) {
        rec = { base: now, ids: {} };
        if (!hadOld) { seenMem[lid] = rec; B.idb.set(key, rec); return; }
      }
      if (!hadOld) { seenMem[lid] = rec; return; }
      var old = titleIds(oldRaw), added = 0;
      [newRaw.movies || [], newRaw.series || []].forEach(function (list) {
        for (var i = 0; i < list.length; i++) { var id = list[i].id; if (!old[id] && !rec.ids[id]) { rec.ids[id] = now; added++; } }
      });
      if (added) {
        var keys = Object.keys(rec.ids);
        if (keys.length > SEEN_MAX) keys.sort(function (a, b) { return rec.ids[b] - rec.ids[a]; }).slice(SEEN_MAX).forEach(function (k) { delete rec.ids[k]; });
        B.idb.set(key, rec);
        Lib.seenVersion++;
      }
      seenMem[lid] = rec;
    }).catch(B.noop);
  };
  /** Eerste keer gezien (ms) of 0 (stond er al bij de eerste catalogus, of nog niet geladen: dan op de achtergrond). */
  Lib.firstSeen = function (sid, id) {
    var lid = String(sid || '').toLowerCase();
    var rec = seenMem[lid];
    if (!rec) {
      if (!seenAsk[lid] && sid) {
        seenAsk[lid] = true;
        B.idb.get('seen:' + sid).then(function (r) { if (r && r.ids && !seenMem[lid]) { seenMem[lid] = r; Lib.seenVersion++; if (Object.keys(r.ids).length) B.emit('seen'); } }).catch(B.noop);
      }
      return 0;
    }
    return rec.ids[id] || 0;
  };

  /** build 128: bibliotheek van een willekeurige server ophalen (catalogi van andere servers, xs.js). */
  Lib.fetchLibrary = function (src, check) { return fetchLibrary(src, check); };
  /**
   * Server kiezen en laden: eerst de cache (meteen zichtbaar), daarna verversen als hij oud is.
   * build 130: opts.onLib(ok) zodra de bibliotheek binnen is (true), mislukt (false) of ingehaald door een andere keuze
   * (null); de gids laadt daarna verder.
   */
  Lib.select = function (src, force, opts) {
    var my = ++gen;
    var prev = Lib.source;
    Lib.source = src;
    Lib.error = null;
    Lib.episodeCache = {};
    movieInfoCache.clear(); // build 97
    Lib.stalker = null;
    if (!src) { Lib.raw = { channels: [], movies: [], series: [], epg: {} }; Lib.applyFilters(); libDone(opts, null); return Promise.resolve(); }
    // eenmalige uitleg: een http-server loopt in de browser via de server van Bingr
    if (B.isInsecure(src.serverURL || src.m3uURL || '') && !B.store.get('httpNoteShown', false) && B.ui && B.ui.toast) {
      B.store.set('httpNoteShown', true);
      setTimeout(function () { B.ui.toast(L('Your servers use http: they go through Bingr’s server here. See Settings → About.'), 7000); }, 1200);
    }
    Lib.loading = true;
    B.emit('loading');
    // build 147: in stukken gelezen (B.idb.getBig), zodat het lezen van 10k+ titels de hoofdthread niet vasthoudt
    return B.idb.getBig('lib:' + src.id).then(function (cached) {
      if (my !== gen) { libDone(opts, null); return; }
      if (cached && cached.lib && !force) {
        Lib.raw = cached.lib; Lib.raw.epg = Lib.raw.epg || {};
        Lib.noteCatchup(src.id, Lib.raw.channels);   // build 178
        Lib.loading = false;
        Lib.applyFilters();
        loadEpg(src, Lib.raw, false);
        // build 145: met een bewaarde lijst wordt niets vanzelf opgehaald (geen vernieuwtermijn meer); na het kiezen van een
        // profiel volgt de keuze van "Servers laden bij openen" (B.xs.afterProfileOpen, via Lib.fromCache)
        Lib.fromCache = true;
        libDone(opts, true);
        return;
      }
      Lib.fromCache = false;
      // andere server zonder cache: niet de bibliotheek van de vorige server laten staan (browser)
      if (!prev || !src || String(prev.id).toLowerCase() !== String(src.id).toLowerCase()) {
        Lib.raw = { channels: [], movies: [], series: [], epg: {} };
        Lib.applyFilters(true);
      }
      return Lib.refresh(src, my, opts);
    });
  };
  function libDone(opts, ok) { if (opts && opts.onLib) { var f = opts.onLib; opts.onLib = null; try { f(ok); } catch (e) { /* stil */ } } }
  /** build 225: staat er een bewaarde catalogus van deze server in het geheugen? (alleen dan mag een gelijke download overgeslagen worden) */
  Lib.haveCatalog = function (src) {
    var r = Lib.raw;
    return !!(src && Lib.source && String(Lib.source.id).toLowerCase() === String(src.id).toLowerCase() && r && ((r.channels || []).length + (r.movies || []).length + (r.series || []).length) > 0);
  };
  // build 225: een veranderde catalogus komt pas op het scherm als je niet kijkt en niet in Live TV (lijst of tv-gids) zit;
  // de laatste wacht in een wachtrij met één plek. Alleen voor het automatisch bijwerken (opts.auto), nooit voor een handmatige keuze.
  var pend = B.b225 ? B.b225.makeQueue() : null, pendTimer = null;
  function busyNow() { return B.b225.busy(B.ui && B.ui.router ? B.ui.router.current : null, !!(B.player && B.player.current)); }
  function stopPend() { if (pendTimer) { clearInterval(pendTimer); pendTimer = null; } }
  Lib.flushPending = function () {
    if (!pend || !pend.has()) { stopPend(); return false; }
    var it = pend.take(busyNow());
    if (!it) return false;
    stopPend();
    if (it.my !== gen || !Lib.source || String(Lib.source.id).toLowerCase() !== String(it.src.id).toLowerCase()) { if (it.tr) it.tr.end('cancelled'); return false; }
    applyLib(it.src, it.lib, it.ownEpg, it.tr);
    return true;
  };
  if (pend) {
    window.addEventListener('hashchange', function () { if (pend.has()) setTimeout(Lib.flushPending, 400); });
    B.on('playerClosed', function () { if (pend.has()) setTimeout(Lib.flushPending, 600); });
    B.on('wipe', function () { pend.clear(); stopPend(); });
  }
  Lib.pendingApply = function () { return !!(pend && pend.has()); };
  /** De nieuwe catalogus de actieve maken (na het bewaren, of later uit de wachtrij). */
  function applyLib(src, lib, ownEpg, tr) {
    var epg = Lib.raw && Lib.source && Lib.source.id === src.id ? Lib.raw.epg : {};
    lib.epg = ownEpg || epg || {};
    // build 140: nieuwe titels t.o.v. de vorige catalogus van deze server (Nieuw op Bingr)
    Lib.noteSeen(src, Lib.source && Lib.source.id === src.id ? Lib.raw : null, lib);
    Lib.raw = lib;
    Lib.loading = false;
    var applied = Lib.applyFilters(false, tr);
    return applied;
  }
  Lib.refresh = function (src, my, opts) {
    my = my || gen;
    Lib.loading = true;
    B.emit('loading');
    var check = !!(opts && opts.auto && B.b225 && Lib.haveCatalog(src));
    return fetchLibrary(src, check).then(function (lib) {
      // build 225: dezelfde download als de vorige keer: niets verwerken, bewaren of tekenen; alleen de gids ververst
      if (lib.unchanged) {
        if (opts) opts.unchanged = true;
        if (my !== gen) { libDone(opts, null); return; }
        Lib.loading = false;
        if (Lib.raw && lib.epgURL) Lib.raw.epgURL = lib.epgURL;
        B.emit('loading');
        libDone(opts, true);
        return Lib.raw ? loadEpg(src, Lib.raw, true) : undefined;
      }
      // Jellyfin/Emby leveren hun gids zelf mee; bij de andere komt hij later uit XMLTV
      var ownEpg = B.media.isMediaServer(src.kind) ? (lib.epg || {}) : null;
      lib.epg = ownEpg || {};
      var tr = lib._upd || null;
      lib.wkv = 154; // build 154: titels met de opschoning van build 154 (xs.js: migratie van gezien)
      if (B.b225) B.b225.begin(src.id);
      var saved = B.idb.setBig('lib:' + src.id, { at: Date.now(), lib: lib }, 'lib', 'arrays');
      if (B.b225) B.b225.commit(src.id, lib._hash, saved);   // pas na het bewaren
      if (tr) saved = tr.time('save', saved);
      // alleen de zenders apart, voor de reservebron op andere servers
      B.idb.set('chan:' + src.id, lib.channels.map(function (c) { return { name: c.name, epgID: c.epgID, streamURL: c.streamURL, stalkerCmd: c.stalkerCmd || null }; }));
      if (my !== gen) { libDone(opts, null); if (tr) tr.end('cancelled'); return; }
      // build 225: je kijkt of zit in Live TV: de laatste catalogus wacht tot je weg bent (de gids ververst wel gewoon)
      if (pend && opts && opts.auto && busyNow()) {
        Lib.loading = false;
        pend.put({ src: src, lib: lib, ownEpg: ownEpg, tr: tr, my: my });
        if (!pendTimer) pendTimer = setInterval(Lib.flushPending, 2000);
        if (opts) opts.deferred = true;
        libDone(opts, true);
        return loadEpg(src, lib, true);
      }
      var applied = applyLib(src, lib, ownEpg, tr);
      if (tr) Promise.all([saved, applied]).then(function (r) { tr.end(r[1] === 'cancelled' ? 'cancelled' : 'ok'); }, function () { tr.end('failed'); });
      libDone(opts, true);
      return loadEpg(src, lib, true);
    }, function (e) {
      if (my !== gen) { libDone(opts, null); return; }
      Lib.loading = false;
      libDone(opts, false);
      // build 151c: leesbare melding (bv. "De server reageert niet (time-out)") in plaats van een kale code als http_502
      if (!Lib.raw.channels.length && !Lib.raw.movies.length && !Lib.raw.series.length) Lib.error = (B.netMessage && B.netMessage(e)) || (e && e.message) || L('Something went wrong. Please try again.');
      B.emit('library');
    });
  };

  /** Afleveringen van een serie (M3U: al in de lijst; Xtream: get_series_info; Plex/Jellyfin/Emby/Stremio: hun API). */
  var epPending = {};
  // build 128: een serie van een andere server (s._src) haalt zijn afleveringen bij die server; afleveringen krijgen _src
  function tagEps(s, r) {
    if (s._src && r && r.episodes) r.episodes.forEach(function (e) { if (e && !e._src) e._src = s._src; });
    return r;
  }
  Lib.episodes = function (s) {
    if (s.episodes && s.episodes.length) return Promise.resolve(tagEps(s, { episodes: s.episodes, info: null }));
    var ck = (s._src ? String(s._src.id).toLowerCase() + '|' : '') + s.id;
    if (Lib.episodeCache[ck]) return Promise.resolve(Lib.episodeCache[ck]);
    // één verzoek tegelijk per serie (de detailpagina vraagt afleveringen en info tegelijk op)
    if (!epPending[ck]) {
      epPending[ck] = episodesNow(s, ck).then(function (r) { return tagEps(s, r); });
      var done = function () { delete epPending[ck]; };
      epPending[ck].then(done, done);
    }
    return epPending[ck];
  };
  function episodesNow(s, ck) {
    var src = s._src || Lib.source;
    if (src && B.media.isMediaServer(src.kind)) {
      return B.media.episodes(src, s).then(function (eps) {
        var r = { episodes: eps || [], info: null };
        if (r.episodes.length) Lib.episodeCache[ck] = r;
        return r;
      }, function () { return { episodes: [], info: null }; });
    }
    if (!src || src.kind !== 'Xtream Codes') return Promise.resolve({ episodes: [], info: null });
    var x = new P.Xtream(src, D.secret(src, 'password'));
    return x.episodes(s).then(function (r) {
      if (r.episodes.length) Lib.episodeCache[ck] = r;
      return r;
    }, function () { return { episodes: [], info: null }; });
  };
  /** build 97: Xtream-filminfo per xtreamVodID onthouden (zoals episodeCache), hooguit ~200; per server, geleegd bij een andere server. */
  var movieInfoCache = new Map(), MOVIE_INFO_CAP = 200;
  Lib.movieInfo = function (m) {
    var src = (m && m._src) || Lib.source;
    if (!src || src.kind !== 'Xtream Codes' || !m || m.xtreamVodID == null) return Promise.resolve(null);
    var key = src.id + '|' + m.xtreamVodID;
    if (movieInfoCache.has(key)) {
      var hit = movieInfoCache.get(key);
      movieInfoCache.delete(key); movieInfoCache.set(key, hit); // recent gebruikt achteraan
      return hit;
    }
    var p = new P.Xtream(src, D.secret(src, 'password')).vodInfo(m.xtreamVodID).then(function (info) {
      if (!info && movieInfoCache.get(key) === p) movieInfoCache.delete(key); // niets gekregen: later opnieuw proberen
      p._v = info || null;
      return info || null;
    }, function () { if (movieInfoCache.get(key) === p) movieInfoCache.delete(key); return null; });
    movieInfoCache.set(key, p);
    while (movieInfoCache.size > MOVIE_INFO_CAP) movieInfoCache.delete(movieInfoCache.keys().next().value);
    return p;
  };
  /** build 97: al opgehaalde Xtream-info zonder netwerk (of null). */
  Lib.movieInfoCached = function (m) {
    var src = (m && m._src) || Lib.source;
    if (!src || !m || m.xtreamVodID == null) return null;
    var p = movieInfoCache.get(src.id + '|' + m.xtreamVodID);
    return p && p._v !== undefined ? p._v : null;
  };

  /** Stremio: alle directe streams van een titel ("movie|tt…" of "series|tt…:s:e"). */
  Lib.stremioStreams = function (ref, srcArg) {
    var src = srcArg || Lib.source;
    if (!src || src.kind !== 'Stremio' || !ref) return Promise.resolve([]);
    return B.media.stremioFor(src).then(function (st) { return st.streams(ref); }, function () { return []; });
  };
  /** Afspeel-URL (MAC-portal: eerst een link aanmaken; Stremio: gekozen of eerste directe stream). */
  var otherStalkers = {};
  Lib.resolveURL = function (item, live) {
    // build 226: BingrTV (mp4 op bingrtv.bingr.online): altijd de verse, ondertekende link uit de lijst van de server
    var btv = B.b226 && B.b226.infoOf(item);
    if (btv && B.b226ui) return B.b226ui.freshURL(btv.id, item.streamURL);
    // build 128: item van een andere server (afspelen via die server, zonder te wisselen)
    var src = (item && item._src) || Lib.source;
    var own = !item._src || (Lib.source && String(Lib.source.id).toLowerCase() === String(item._src.id).toLowerCase());
    if (item.stremio && !item.streamURL) {
      return Lib.stremioStreams(item.stremio, src).then(function (list) { return list.length ? list[0].url : null; });
    }
    if (item.stalkerCmd && src && src.kind === 'Stalker / MAC-portal') {
      var st;
      if (own) { st = Lib.stalker || new P.Stalker(src); Lib.stalker = st; }
      else { var lk = String(src.id).toLowerCase(); st = otherStalkers[lk] || (otherStalkers[lk] = new P.Stalker(src)); }
      return st.createLink(item.stalkerCmd, live).then(function (u) { return u || item.streamURL; }, function () { return item.streamURL; });
    }
    // build 179 (#16): WebDAV via de service worker (inlog als kop)
    if (src && src.kind === 'WebDAV' && B.webdav && item.streamURL) return B.webdav.playURL(src, item.streamURL);
    return Promise.resolve(item.streamURL);
  };

  // MARK: reservebron (= BackupSources.kt): dezelfde zender op een andere server

  var bPrefix = /^\s*[a-z]{2,3}\s*[:|]\s*|^\s*[\[(|]\s*[a-z]{2,3}\s*[\])|]\s*|^\s*[a-z]{2}\s+-\s+/;
  var bQuality = /\b(?:hd|fhd|uhd|4k|sd|hevc|h\.?265|h\.?264|1080[pi]?|720p|2160p|50fps|60fps|backup|raw)\b/g;
  Lib.normalizeName = function (name) {
    var s = B.fold(name).trim();
    for (var i = 0; i < 2; i++) s = s.replace(bPrefix, '');
    s = s.replace(bQuality, ' ').replace(/ᴴᴰ/g, ' ').replace(/ʰᵈ/g, ' ');
    return s.replace(/[^\w+]|_/g, '');
  };
  var IPTV = ['M3U / M3U8', 'Xtream Codes', 'Stalker / MAC-portal'];
  Lib.backupChannels = function (ch) {
    // build 129: "andere bron" = elke andere server dan die van de zender zelf (ook de actieve, als de zender van een
    // andere server komt); server-id hoofdletterongevoelig. Is de catalogus van die server geladen, dan de gefilterde
    // weergave (kinderslot, leeftijd en verborgen categorieën van het profiel), anders de zenderlijst uit de cache.
    var own = ch && ch._src && !(B.xs && B.xs.isActive(ch._src.id)) ? ch._src : Lib.source;
    var cur = own ? String(own.id).toLowerCase() : null;
    var others = D.sources.filter(function (s) { return String(s.id).toLowerCase() !== cur && IPTV.indexOf(s.kind) >= 0; });
    // actieve server eerst, daarna de rest in de volgorde van het account
    others.sort(function (a, b) { return (B.xs && B.xs.isActive(b.id) ? 1 : 0) - (B.xs && B.xs.isActive(a.id) ? 1 : 0); });
    var epg = ch.epgID ? String(ch.epgID).trim().toLowerCase() : null;
    var norm = Lib.normalizeName(ch.name);
    if (!epg && norm.length < 2) return Promise.resolve([]);
    return Promise.all(others.map(function (src) {
      var view = B.xs ? B.xs.view(src.id) : null;
      // build 140: kinderprofiel alleen uit de gefilterde weergave (de zenderlijst uit de cache is niet gefilterd)
      var kidsP = B.app && B.app.profile && B.app.profile.kids;
      var pending = view && view.channels ? Promise.resolve(view.channels) : (kidsP ? Promise.resolve(null) : B.idb.get('chan:' + src.id));
      return pending.then(function (list) {
        if (!list) return null;
        var hit = null, byEpg = false;
        if (epg) for (var i = 0; i < list.length; i++) if (list[i].epgID && String(list[i].epgID).trim().toLowerCase() === epg) { hit = list[i]; byEpg = true; break; }
        if (!hit) for (var j = 0; j < list.length; j++) if (Lib.normalizeName(list[j].name) === norm) { hit = list[j]; break; }
        if (!hit || (!hit.streamURL && !hit.stalkerCmd)) return null;
        return { source: src, name: hit.name, url: hit.streamURL, stalkerCmd: hit.stalkerCmd, byEpg: byEpg, channel: hit };
      }).catch(function () { return null; });
    })).then(function (r) { return r.filter(Boolean).sort(function (a, b) { return (b.byEpg ? 1 : 0) - (a.byEpg ? 1 : 0); }); });
  };
  Lib.resolveBackup = function (h) {
    if (h.stalkerCmd && h.source.kind === 'Stalker / MAC-portal') {
      return new P.Stalker(h.source).createLink(h.stalkerCmd, true).then(function (u) { return u || h.url; }, function () { return h.url; });
    }
    return Promise.resolve(h.url);
  };

  /** Andere servers op de achtergrond laden (voor de reservebron), één tegelijk. */
  Lib.warmOthers = function () {
    var cur = Lib.source ? Lib.source.id : null;
    var list = D.sources.filter(function (s) { return s.id !== cur && IPTV.indexOf(s.kind) >= 0; });
    var chain = Promise.resolve();
    list.forEach(function (src) {
      chain = chain.then(function () {
        return B.idb.get('chan:' + src.id).then(function (c) {
          if (c) return;
          return fetchLibrary(src).then(function (lib) {
            B.idb.set('chan:' + src.id, lib.channels.map(function (x) { return { name: x.name, epgID: x.epgID, streamURL: x.streamURL, stalkerCmd: x.stalkerCmd || null }; }));
          }, B.noop);
        });
      });
    });
    return chain;
  };

  // MARK: zoeken en collecties

  /** Opgevouwen titel (kleine letters, zonder accenten), één keer per item berekend. */
  function folded(x, field) {
    var k = field === 'name' ? '_fn' : field === 'group' ? '_fg' : '_ft';
    return x[k] != null ? x[k] : (x[k] = B.fold(x[field]));
  }
  // build 149: zoeksleutels één keer vooraf (in stukjes), niet bij de eerste zoekopdracht voor 30k titels tegelijk
  Lib.warmers.push(function () {
    var l = Lib.lib; // niet wachten: Home hoeft hier niet op
    B.chunked(l.channels || [], function (x) { folded(x, 'name'); })
      .then(function () { return B.chunked(l.movies || [], function (x) { folded(x, 'title'); }); })
      .then(function () { return B.chunked(l.series || [], function (x) { folded(x, 'title'); }); }).catch(B.noop);
  });
  Lib.search = function (q, limit) {
    // build 149: woorden, normaliseren en rangschikken (search.js)
    if (B.search && B.search.rankSync) return B.search.rankSync([Lib.lib], q, limit || 40);
    var f = B.fold(q).trim();
    if (!f) return { channels: [], movies: [], series: [] };
    limit = limit || 40;
    function hit(list, field) {
      var starts = [], contains = [];
      for (var i = 0; i < list.length && starts.length < limit; i++) {
        var idx = folded(list[i], field).indexOf(f);
        if (idx === 0) starts.push(list[i]); else if (idx > 0 && contains.length < limit) contains.push(list[i]);
      }
      return starts.concat(contains).slice(0, limit);
    }
    return { channels: hit(Lib.lib.channels, 'name'), movies: hit(Lib.lib.movies, 'title'), series: hit(Lib.lib.series, 'title') };
  };

  /**
   * Inhoud van een collectie (handmatig: lijst met id's; slim: zoekwoorden, soorten, groep, server).
   * Per bibliotheekversie en collectieversie gecachet: bij het scrollen wordt niets opnieuw doorzocht.
   */
  Lib.collectionItems = function (c, limit) {
    limit = limit || 60;
    // build 128: over alle servers (xs.js), per bibliotheek-, catalogus- en remapversie gecachet
    var key = 'coll:' + c.id + '|' + (c.updatedAt || '') + '|' + limit + '|' + (Lib.source ? Lib.source.id : '') + '|' + (B.xs ? B.xs.version + '|' + B.xs.rulesVersion() : '');
    return Lib.memo(key, function () { return B.xs ? B.xs.collectionItems(c, limit) : collectionItems(c, limit); });
  };
  /** Zonder cache (voorbeeld in het formulier). */
  Lib.resolveCollection = function (c, limit) { return B.xs ? B.xs.collectionItems(c, limit || 200) : collectionItems(c, limit || 200); };
  function collectionItems(c, limit) {
    var lib = Lib.lib, out = [];
    var src = Lib.source ? String(Lib.source.id).toLowerCase() : '';
    if (c.sourceID && String(c.sourceID).toLowerCase() !== src) return [];
    if (c.kind === 'smart') {
      var words = String(c.query || '').split(',').map(function (w) { return B.fold(w).trim(); }).filter(Boolean);
      if (!words.length) return [];
      var types = Array.isArray(c.types) ? c.types : ['channel', 'movie', 'series'];
      var pools = [['channel', lib.channels, 'name'], ['movie', lib.movies, 'title'], ['series', lib.series, 'title']];
      // zoals CollectionResolver op iOS: een zoekwoord in de titel óf de categorie; per soort hooguit `limit`
      pools.forEach(function (p) {
        if (types.indexOf(p[0]) < 0) return;
        var pool = c.group ? (Lib.byGroup(p[0])[c.group] || []) : p[1];
        var n = 0;
        for (var i = 0; i < pool.length && n < limit; i++) {
          var x = pool[i];
          var t = folded(x, p[2]), g = folded(x, 'group');
          for (var w = 0; w < words.length; w++) if (t.indexOf(words[w]) >= 0 || g.indexOf(words[w]) >= 0) { out.push({ type: p[0], item: x }); n++; break; }
        }
      });
      return out;
    }
    (c.items || []).forEach(function (it) {
      var hit = it && lib.byId[it.id];
      if (hit && (!it.type || hit.type === it.type) && out.length < limit) out.push(hit);
    });
    return out;
  }

  // MARK: Top 10 (zoals localTopMovies op Android: best beoordeeld, anders nieuwste)

  Lib.top10 = function (items) {
    var key = items === Lib.lib.movies ? 'top10:m' : items === Lib.lib.series ? 'top10:s' : null;
    return key ? Lib.memo(key, function () { return top10(items); }) : top10(items);
  };
  function top10(items) {
    var withPoster = items.filter(function (x) { return x.poster; });
    var pool = withPoster.length ? withPoster : items;
    var rated = pool.filter(function (x) { return (x.rating || 0) > 0; });
    // build 148: alleen de eerste 10 zoeken (B.topN), niet 37k titels sorteren; zelfde uitkomst
    if (rated.length >= 10) return uniq10(B.topN(rated, 40, function (a, b) { return (b.rating || 0) - (a.rating || 0); }));
    var recent = pool.filter(function (x) { return x.addedAt; });
    if (recent.length >= 10) return uniq10(B.topN(recent, 40, function (a, b) { return b.addedAt - a.addedAt; }));
    return uniq10(pool.slice(0, 40));
  }
  /** build 151: Top 10 zonder dezelfde titel twee keer (andere taal/kwaliteit in een andere categorie), bron in de audio-/app-taal. */
  function uniq10(list) {
    var X = B.xs;
    if (!X || !X.dedupeHome || !list.length) return list.slice(0, 10);
    // één soort per lijst: de soort in de sleutel doet er hier niet toe
    return X.dedupeHome(list.map(function (x) { return { type: 'movie', item: x }; })).slice(0, 10).map(function (hh) { return hh.item; });
  }
  Lib.recent = function (items, n) {
    var key = items === Lib.lib.movies ? 'recent:m:' + (n || 30) : items === Lib.lib.series ? 'recent:s:' + (n || 30) : null;
    function run() { return B.topN(items.filter(function (x) { return x.addedAt; }), n || 30, function (a, b) { return b.addedAt - a.addedAt; }); }
    return key ? Lib.memo(key, run) : run();
  };
})();
