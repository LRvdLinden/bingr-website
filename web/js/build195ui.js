/*
 * Build 195: "Nieuwe aflevering" in Verder kijken (regels en tests: build195.js). Alleen series in Mijn lijst waarvan je
 * minstens één aflevering hebt gezien en waarbij je bij bent. De afleveringen komen uit de serie-informatie van de server
 * (Lib.episodes); bij het openen van Home worden ze ververst (hooguit eens per 10 minuten per serie). Wat "bij" is volgt uit
 * de gezien-gegevens van het actieve profiel (synchroniseren zoals de rest), dus elk profiel heeft zijn eigen tegels.
 */
(function () {
  'use strict';
  var B = window.B;
  if (!B || !B.b195 || !B.screens || !B.xs) return;
  var S = B.screens, D = B.data, Lib = B.lib, X = B.xs, P = B.b195;
  var L = function () { return B.L.apply(null, arguments); };
  var MAX_SERIES = 40, FRESH_MS = 10 * 60 * 1000, PARALLEL = 3;
  var fetchedAt = Object.create(null), running = false;

  function profId() { return (B.app && B.app.profile && B.app.profile.id) || ''; }
  function dkey() { return 'b195.dismissed.' + String(profId()).toLowerCase(); }
  function dismissed() { try { return B.store.get(dkey(), {}) || {}; } catch (e) { return {}; } }
  function epCacheKey(s) { return (s._src ? String(s._src.id).toLowerCase() + '|' : '') + s.id; }

  /** Series in Mijn lijst met minstens één gekeken aflevering (zonder afleveringen op te halen). */
  function listSeries() {
    if (!D.setList) return [];
    return X.listTiles('myList', 'title').filter(function (hit) {
      return hit.type === 'series' && hit.item && S.seriesWatchedCount(hit.item) > 0;
    }).map(function (hit) { return hit.item; }).slice(0, MAX_SERIES);
  }

  /** Kandidaten uit de al geladen afleveringen (synchroon, volgt de actuele gezien-gegevens). */
  function candidates() {
    var out = [];
    listSeries().forEach(function (s) {
      var r = s.episodes && s.episodes.length ? { episodes: s.episodes } : Lib.episodeCache[epCacheKey(s)];
      if (!r || !r.episodes || !r.episodes.length) return;
      var ep = P.next(r.episodes, function (e) { return S.episodeWatched(s, e); });
      if (ep) out.push({ key: X.keyOf(s), series: s, ep: ep });
    });
    return out;
  }

  function progressKeys() {
    var seen = Object.create(null);
    try { X.continueEntries(60).forEach(function (c) { if (c.type === 'series' && c.x) seen[X.keyOf(c.x)] = 1; }); } catch (e) { /* stil */ }
    return seen;
  }

  S.newEpisodeEntries = function () {
    var pk = progressKeys();
    return P.entries(candidates(), dismissed(), function (k) { return !!pk[k]; });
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

  /** Haalt de afleveringen van de gekeken series in Mijn lijst opnieuw op en meldt 'b195' als er iets veranderde. */
  S.refreshNewEpisodes = function () {
    if (running || !B.plan.has('continue_watching')) return;
    var list = listSeries().filter(function (s) { return !(s.episodes && s.episodes.length); });
    if (!list.length) return;
    running = true;
    var before = JSON.stringify(candidates().map(function (c) { return c.key + '|' + P.dismissKey(c.ep); }));
    var idx = 0, active = 0;
    function done() {
      var after = JSON.stringify(candidates().map(function (c) { return c.key + '|' + P.dismissKey(c.ep); }));
      running = false;
      if (after !== before) B.emit('b195');
    }
    function next() {
      while (active < PARALLEL && idx < list.length) {
        (function (s) {
          active++;
          var ck = epCacheKey(s);
          if (!fetchedAt[ck] || Date.now() - fetchedAt[ck] > FRESH_MS) { delete Lib.episodeCache[ck]; fetchedAt[ck] = Date.now(); }
          var p; try { p = Lib.episodes(s); } catch (e) { p = Promise.resolve(); }
          p.then(B.noop, B.noop).then(function () { active--; if (idx >= list.length && !active) done(); else next(); });
        })(list[idx++]);
      }
      if (!list.length || (idx >= list.length && !active)) done();
    }
    next();
  };
  S._b195 = { candidates: candidates, dismissed: dismissed };
})();
