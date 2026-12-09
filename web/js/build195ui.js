/*
 * Build 195/196: "Nieuwe aflevering" in Verder kijken (regels en tests: build195.js). Alleen series in Mijn lijst waarvan je
 * minstens één gewone aflevering hebt gezien; de tegel is de eerste ongeziene aflevering na de laatst geziene.
 * Build 196: series van ALLE servers van het profiel (niet alleen de actieve; elke serie haalt zijn afleveringen bij de
 * eigen server), de hele lijst zonder limiet, en de afleveringen per serie hooguit elke 2 uur opnieuw (op de achtergrond,
 * ±3 tegelijk; een mislukte serie stopt de rest niet en houdt zijn laatste goede afleverlijst). De gezien-gegevens komen
 * van het actieve profiel (synchroniseren zoals de rest), dus elk profiel heeft zijn eigen tegels.
 */
(function () {
  'use strict';
  var B = window.B;
  if (!B || !B.b195 || !B.screens || !B.xs) return;
  var S = B.screens, D = B.data, Lib = B.lib, X = B.xs, P = B.b195;
  var L = function () { return B.L.apply(null, arguments); };
  var FRESH_MS = 2 * 60 * 60 * 1000, RETRY_MS = 10 * 60 * 1000, TICK_MS = 5 * 60 * 1000, PARALLEL = 3;
  var fetchedAt = Object.create(null), running = false, lastSig = null;

  function profId() { return (B.app && B.app.profile && B.app.profile.id) || ''; }
  function dkey() { return 'b195.dismissed.' + String(profId()).toLowerCase(); }
  function dismissed() { try { return B.store.get(dkey(), {}) || {}; } catch (e) { return {}; } }
  function epCacheKey(s) { return (s._src ? String(s._src.id).toLowerCase() + '|' : '') + s.id; }

  /**
   * Series in Mijn lijst van alle servers van het profiel met minstens één gekeken aflevering (zonder afleveringen op te
   * halen), nieuwste eerst, zonder limiet. Per server een eigen serie (geen samenvoeging op titel: elke server heeft zijn
   * eigen afleveringen); tegels uit catalogmeta (server nog niet geladen of verwijderd) worden overgeslagen.
   */
  function listSeries() {
    if (!D.setList || !X.tileFor) return [];
    var out = [], seen = Object.create(null);
    D.setList('myList').forEach(function (k) {
      var p = X.split ? X.split(k) : null;
      if (p && String(p.sid).toLowerCase() === 'bingrtv') return;   // build 229: BingrTV hoort bij geen server
      if (p && B.discover && B.discover.isExternal && B.discover.isExternal(p.item)) return;
      var hit; try { hit = X.tileFor(k, 'title', 'myList'); } catch (e) { hit = null; }
      if (!hit || hit.type !== 'series' || !hit.item || hit.item._key) return;
      var key = X.keyOf(hit.item);
      if (seen[key]) return;
      seen[key] = 1;
      if (S.seriesWatchedCount(hit.item) > 0) out.push(hit.item);
    });
    return out;
  }

  /** Kandidaten uit de al geladen afleveringen (synchroon, volgt de actuele gezien-gegevens); per server een eigen kandidaat. */
  var counts = Object.create(null);
  function scan() {
    var out = [], cnt = Object.create(null);
    listSeries().forEach(function (s) {
      var r = s.episodes && s.episodes.length ? { episodes: s.episodes } : Lib.episodeCache[epCacheKey(s)];
      if (!r || !r.episodes || !r.episodes.length) return;
      var w = function (e) { return S.episodeWatched(s, e); };
      var ep = P.next(r.episodes, w);
      if (!ep) return;
      var key = X.keyOf(s);
      cnt[key] = P.count(r.episodes, w);
      out.push({ key: key, series: s, ep: ep });
    });
    counts = cnt;
    return out;
  }
  function candidates() { return scan(); }
  /** Build 196: aantal nieuwe afleveringen van een serie in Mijn lijst voor de banner (uit de laatste scan, O(1)). */
  S.newEpisodeCount = function (x) { return (x && !x._key && counts[X.keyOf(x)]) || 0; };
  function sigOf() { return JSON.stringify(candidates().map(function (c) { return c.key + '|' + P.dismissKey(c.ep); })); }

  /** Series met een voortgangstegel, op serversleutel: een serie met dezelfde titel op een andere server blokkeert niet. */
  function progressKeys() {
    var seen = Object.create(null);
    try { X.continueEntries(100000).forEach(function (c) { if (c.type === 'series' && c.x) seen[X.keyOf(c.x)] = 1; }); } catch (e) { /* stil */ }
    return seen;
  }

  S.newEpisodeEntries = function () {
    var pk = progressKeys();
    var list = P.entries(candidates(), dismissed(), function (k) { return !!pk[k]; }), out = [];
    // dezelfde serie op twee servers = één tegel (de eerste in Mijn lijst), na het weglaten van wat al een voortgangstegel heeft
    list.forEach(function (c) {
      for (var i = 0; i < out.length; i++) if (X.sameWork('series', out[i].series, c.series)) return;
      out.push(c);
    });
    return out;
  };

  function lang() { return B.lang === 'nl' ? 'nl' : 'en'; }

  /**
   * Build 199: de aflevering van de tegel afspelen, vanaf het begin, via de server van de serie (episodeItem neemt _src van de
   * aflevering of serie mee, dus de actieve server wisselt niet). Vergrendeld (pincode) of een profiel met leeftijdsgrens:
   * de seriepagina (daar zit de controle). Mislukt iets: de seriepagina met een melding, nooit stil niets.
   */
  function openSeries(s) { try { B.ui.router.go(S.titleLink('series', s).slice(1)); } catch (e) { B.log('b199', e); } }
  function playNew(c, card) {
    var s = c.series, locked = false, limited = false;
    try { locked = !!(B.b176ui && B.b176ui.isLocked && B.b176ui.isLocked(s, 'series')); } catch (e) { locked = true; }
    try { var pr = B.app && B.app.profile; limited = !!(pr && D.ageLimit && D.ageLimit(pr) != null); } catch (e) { limited = true; }
    var B9 = B.b199;
    if (!B9 || B9.route(!!s, !!c.ep, locked, limited) !== 'play') { openSeries(s); return; }
    try {
      var r = s.episodes && s.episodes.length ? { episodes: s.episodes } : Lib.episodeCache[epCacheKey(s)];
      var eps = (r && r.episodes) || [];
      var e = B9.find(eps, c.ep.season, c.ep.number) || c.ep;
      B.player.playVOD(B.player.episodeItem(e, s), { episodes: eps, series: s, resume: 0 });
    } catch (err) {
      B.log('b199', err);
      try { B.ui.toast(B.L('Something went wrong. Please try again.')); } catch (e2) { /* stil */ }
      openSeries(s);
    }
  }

  var baseCards = S.continueCards;
  S.continueCards = function (max) {
    max = max || 20;
    var cards = baseCards(max);
    if (cards.length >= max) return cards;
    var extra = [];
    try { extra = S.newEpisodeEntries(); } catch (e) { B.log('b195', e); }
    extra.slice(0, max - cards.length).forEach(function (c) {
      var card = S.posterCard(c.series, 'series', {
        continueKeys: [], badge: P.label(c.ep, lang()),
        newEpisode: { remove: function () { var d = dismissed(); d[c.key] = P.dismissKey(c.ep); try { B.store.set(dkey(), d); } catch (e) { /* stil */ } B.emit('b195'); } }
      });
      // build 199: een tik speelt de aflevering van de tegel af (niet alleen de seriepagina openen)
      card.addEventListener('click', function (ev) {
        if (ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault(); ev.stopImmediatePropagation();
        playNew(c, card);
      }, true);
      cards.push(card);
    });
    return cards;
  };

  function stale(s) { var t = fetchedAt[epCacheKey(s)]; return !t || Date.now() - t > FRESH_MS; }

  /**
   * Ververst op de achtergrond de afleveringen van de gekeken series in Mijn lijst (alle servers) die ouder zijn dan 2 uur,
   * ±3 tegelijk, en meldt 'b195' als de tegels veranderden. Bij een mislukking blijft de laatste goede lijst staan en
   * volgt een nieuwe poging na 10 minuten; één mislukte serie stopt de rest niet.
   */
  S.refreshNewEpisodes = function () {
    if (running || !B.plan.has('continue_watching')) return;
    if (lastSig === null) lastSig = sigOf();
    var list = listSeries().filter(function (s) { return !(s.episodes && s.episodes.length) && stale(s); });
    if (!list.length) { checkChanged(); return; }
    running = true;
    var idx = 0, active = 0, finished = false;
    function done() {
      if (finished) return;
      finished = true; running = false;
      checkChanged();
    }
    function one(s) {
      var ck = epCacheKey(s), old = Lib.episodeCache[ck];
      delete Lib.episodeCache[ck];
      var p; try { p = Lib.episodes(s); } catch (e) { p = Promise.reject(e); }
      return p.then(function (r) {
        var ok = r && r.episodes && r.episodes.length;
        if (ok) fetchedAt[ck] = Date.now();
        else { if (old) Lib.episodeCache[ck] = old; fetchedAt[ck] = Date.now() - FRESH_MS + RETRY_MS; }
      }, function () {
        if (old && !Lib.episodeCache[ck]) Lib.episodeCache[ck] = old;
        fetchedAt[ck] = Date.now() - FRESH_MS + RETRY_MS;
      });
    }
    function next() {
      while (active < PARALLEL && idx < list.length) {
        active++;
        one(list[idx++]).then(B.noop, B.noop).then(function () { active--; if (idx >= list.length && !active) done(); else next(); });
      }
    }
    next();
  };
  /** Banners op de zichtbare covers bijwerken (alleen de overlay: geen nieuwe kaarten, dus geen layoutverspringen). */
  function refreshBanners() { try { S.refreshMarks(); } catch (e) { /* stil */ } }
  function checkChanged() {
    var sig = sigOf();
    var changed = lastSig !== null && sig !== lastSig;
    lastSig = sig;
    if (changed) B.emit('b195');
    refreshBanners();
  }

  // elke 5 minuten kijken of er series ouder zijn dan 2 uur (ook als de speler open staat); Home doet het bij openen
  setInterval(function () { try { if (B.app && B.app.profile) S.refreshNewEpisodes(); } catch (e) { B.log('b195', e); } }, TICK_MS);
  // een catalogus van een andere server is (opnieuw) geladen: hun series in Mijn lijst worden nu zichtbaar
  var catTimer = null;
  function later() { clearTimeout(catTimer); catTimer = setTimeout(function () { try { S.refreshNewEpisodes(); } catch (e) { B.log('b195', e); } }, 3000); }
  B.on('xsCatalog', later); B.on('library', later);
  // na (on)bekeken markeren of Trakt-sync tekent S.refreshMarks de vinkjes opnieuw: eerst de tellingen bijwerken
  var baseMarks = S.refreshMarks;
  S.refreshMarks = function (root) { try { scan(); } catch (e) { B.log('b195', e); } return baseMarks(root); };
  S._b195 = { candidates: candidates, dismissed: dismissed };
})();
