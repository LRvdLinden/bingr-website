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
  function candidates() {
    var out = [];
    listSeries().forEach(function (s) {
      var r = s.episodes && s.episodes.length ? { episodes: s.episodes } : Lib.episodeCache[epCacheKey(s)];
      if (!r || !r.episodes || !r.episodes.length) return;
      var ep = P.next(r.episodes, function (e) { return S.episodeWatched(s, e); });
      if (!ep) return;
      out.push({ key: X.keyOf(s), series: s, ep: ep });
    });
    return out;
  }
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

  var baseCards = S.continueCards;
  S.continueCards = function (max) {
    max = max || 20;
    var cards = baseCards(max);
    if (cards.length >= max) return cards;
    var extra = [];
    try { extra = S.newEpisodeEntries(); } catch (e) { B.log('b195', e); }
    extra.slice(0, max - cards.length).forEach(function (c) {
      cards.push(S.posterCard(c.series, 'series', {
        continueKeys: [], badge: P.label(c.ep, lang()),
        newEpisode: { remove: function () { var d = dismissed(); d[c.key] = P.dismissKey(c.ep); try { B.store.set(dkey(), d); } catch (e) { /* stil */ } B.emit('b195'); } }
      }));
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
  function checkChanged() {
    var sig = sigOf();
    if (lastSig !== null && sig !== lastSig) B.emit('b195');
    lastSig = sig;
  }

  // elke 5 minuten kijken of er series ouder zijn dan 2 uur (ook als de speler open staat); Home doet het bij openen
  setInterval(function () { try { if (B.app && B.app.profile) S.refreshNewEpisodes(); } catch (e) { B.log('b195', e); } }, TICK_MS);
  // een catalogus van een andere server is (opnieuw) geladen: hun series in Mijn lijst worden nu zichtbaar
  var catTimer = null;
  function later() { clearTimeout(catTimer); catTimer = setTimeout(function () { try { S.refreshNewEpisodes(); } catch (e) { B.log('b195', e); } }, 3000); }
  B.on('xsCatalog', later); B.on('library', later);
  S._b195 = { candidates: candidates, dismissed: dismissed };
})();
