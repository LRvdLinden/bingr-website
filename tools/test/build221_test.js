// Build 221: Mijn lijst en Trakt (contract iptv-ios-appletv docs/SYNC221.md): sync-plan met derde snapshot, titels onder elke
// server-id, Voor jou met Trakt en de rij Populair. Draaien: node tools/test/build221_test.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const SRC = fs.readFileSync(path.join(__dirname, '../../web/js/build221.js'), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m + ' (kreeg ' + JSON.stringify(a) + ')'); n++; };

// ---------- pure logica ----------
global.window = globalThis;
globalThis.B = {};
(0, eval)(SRC);
const P = globalThis.B.p221;
const m = (i) => 'movie:' + i, t = (i) => 'tv:' + i;

eq(P.entry(false, 603), 'movie:603', 'entry film');
eq(P.parseEntry('tv:1396'), { isShow: true, tmdb: 1396 }, 'parseEntry serie');
eq(P.parseEntry('tv:0'), null, 'parseEntry 0');
eq(P.entryOfItem('tmdb-movie-603'), 'movie:603', 'tmdb-sleutel film');
eq(P.entryOfItem('tmdb-tv-1396'), 'tv:1396', 'tmdb-sleutel serie');
eq(P.entryOfItem('12345'), null, 'bibliotheek-id is geen tmdb-sleutel');
eq(P.keyOf('srv', 'tv:5'), 'srv|tmdb-tv-5', 'sleutel serie');

// eerste keer (S = null): samenvoegen, niets verwijderen
let pl = P.plan([m(1), m(2)], [m(2), t(3)], null);
eq(pl, { addToList: [m(1)], removeFromList: [], addToTrakt: [t(3)], removeFromTrakt: [] }, 'eerste keer samenvoegen');
// dubbele entries tellen één keer
pl = P.plan([m(1), m(1)], [], null);
eq(pl.addToList, [m(1)], 'dubbele entries');

// nieuw op Trakt/Track
pl = P.plan([m(1), m(2)], [m(1)], [m(1)]);
eq(pl, { addToList: [m(2)], removeFromList: [], addToTrakt: [], removeFromTrakt: [] }, 'nieuw op Trakt');
// nieuw in Bingr
pl = P.plan([m(1)], [m(1), m(2)], [m(1)]);
eq(pl, { addToList: [], removeFromList: [], addToTrakt: [m(2)], removeFromTrakt: [] }, 'nieuw in Bingr');
// verwijderd op Trakt/Track: ook uit Mijn lijst
pl = P.plan([], [m(1)], [m(1)]);
eq(pl, { addToList: [], removeFromList: [m(1)], addToTrakt: [], removeFromTrakt: [] }, 'verwijderd op Trakt');
// verwijderd in Bingr: ook van Trakt
pl = P.plan([m(1)], [], [m(1)]);
eq(pl, { addToList: [], removeFromList: [], addToTrakt: [], removeFromTrakt: [m(1)] }, 'verwijderd in Bingr');
// al aan beide kanten weg: niets
pl = P.plan([], [], [m(1)]);
eq(pl, { addToList: [], removeFromList: [], addToTrakt: [], removeFromTrakt: [] }, 'beide weg');
// toevoegen wint van verwijderen: op Trakt verwijderd en in Bingr opnieuw (bleef) → geen verwijdering uit de lijst als het niet in S stond
pl = P.plan([], [m(7)], [m(1)]);
eq(pl.addToTrakt, [m(7)], 'nieuwe titel in Bingr terwijl een andere weg is');
eq(pl.removeFromList, [], 'andere titel blijft staan');
// beide kanten tegelijk gewijzigd (plan(trakt, lijst, snapshot)): Trakt haalt 1 weg, Bingr haalt 2 weg en voegt 3 toe
pl = P.plan([m(2)], [m(1), m(3)], [m(1), m(2)]);
eq(pl, { addToList: [], removeFromList: [m(1)], addToTrakt: [m(3)], removeFromTrakt: [m(2)] }, 'beide kanten tegelijk');

// nieuwe snapshot
eq(P.nextSynced(P.plan([m(1), m(2)], [m(1)], [m(1)]), [m(1), m(2)]).sort(), [m(1), m(2)], 'next: toegevoegd');
eq(P.nextSynced(P.plan([], [m(1)], [m(1)]), []), [], 'next: verwijderd uit lijst');
eq(P.nextSynced(P.plan([m(1)], [], [m(1)]), [m(1)]), [], 'next: verwijderd van Trakt');
// mislukte aanroepen: niet bijwerken voor die titels (opnieuw proberen)
pl = P.plan([m(1)], [m(1), m(2)], [m(1)]);
eq(P.nextSynced(pl, [m(1)], { add: [m(2)] }), [m(1)], 'next: add mislukt, titel blijft buiten S');
pl = P.plan([m(1)], [], [m(1)]);
eq(P.nextSynced(pl, [m(1)], { remove: [m(1)] }), [m(1)], 'next: remove mislukt, titel blijft in S');
// volgende ronde na een mislukte add: opnieuw proberen
pl = P.plan([m(1)], [m(1), m(2)], [m(1)]);
eq(pl.addToTrakt, [m(2)], 'opnieuw proberen na mislukte add');

// entries van sleutels, met geheugen van eerdere rondes
const table = { 'a|1': m(10), 'b|tmdb-tv-5': t(5) };
const res = (k) => (table[k] || (k.indexOf('|tmdb-') > 0 ? P.entryOfItem(k.split('|')[1]) : null));
let got = P.entriesOfKeys(['a|1', 'a|9', 'b|tmdb-tv-5'], res, { 'a|9': m(99), 'gone|1': m(98) });
eq(got.entries, [m(10), m(99), t(5)], 'sleutel zonder nu bekend TMDB-id telt via het geheugen mee');
eq(Object.keys(got.memory).sort(), ['a|1', 'a|9', 'b|tmdb-tv-5'], 'geheugen alleen van sleutels die er nog staan');
got = P.entriesOfKeys(['a|9'], res, {});
eq(got.entries, [], 'onbekende sleutel doet niet mee');
got = P.entriesOfKeys(['a|1', 'c|2'], (k) => { if (k === 'c|2') throw new Error('x'); return res(k); }, {});
eq(got.entries, [m(10)], 'fout in resolve is geen crash');
// twee sleutels voor dezelfde titel: één entry
got = P.entriesOfKeys(['a|1', 'b|tmdb-movie-10'], res, {});
eq(got.entries, [m(10)], 'twee sleutels, één titel');

// alle sleutels van een titel
eq(P.keysOfEntry(['a|1', 'b|tmdb-movie-10', 'b|tmdb-tv-5'], m(10), res), ['a|1', 'b|tmdb-movie-10'], 'sleutels van een titel op alle servers');
eq(P.keysOfEntry(['a|1'], m(11), res), [], 'andere titel');
// zelfde TMDB-id maar andere soort is een andere titel
eq(P.keysOfEntry(['b|tmdb-tv-10', 'b|tmdb-movie-10'], m(10), res), ['b|tmdb-movie-10'], 'film en serie met hetzelfde id');

// server-id voor een nieuwe tmdb-sleutel
eq(P.pickSid(['a|1', 'b|tmdb-movie-3', 'c|tmdb-tv-4'], 'main'), 'b', 'eerst de server van een tmdb-sleutel');
eq(P.pickSid(['a|1', 'c|2'], 'main'), 'a', 'anders wat al in de lijst staat');
eq(P.pickSid([], 'main'), 'main', 'anders de hoofdserver');
eq(P.pickSid([], null), '00000000-0000-0000-0000-000000000000', 'anders de vaste UUID');

// afwisselen
eq(P.mix([1, 2, 3], ['a'], 10), [1, 'a', 2, 3], 'mix');
eq(P.mix([1, 2, 3], ['a', 'b', 'c'], 4), [1, 'a', 2, 'b'], 'mix met max');
eq(P.mix([], [], 5), [], 'mix leeg');

// Trakt-antwoorden
eq(P.watchlistEntries([{ type: 'movie', movie: { title: 'X', year: 1999, ids: { tmdb: 603 } } }, { type: 'show', show: { title: 'Y', ids: { tmdb: 1396 } } },
  { type: 'movie', movie: { title: 'zonder id', ids: {} } }, { type: 'season', season: {} }, null]), [m(603), t(1396)], 'watchlist → entries, zonder tmdb-id overslaan');
eq(P.watchlistEntries(null), [], 'watchlist leeg/fout');
eq(P.traktItem({ title: 'A', year: 2001, ids: { tmdb: '5' } }, true), { isShow: true, tmdb: 5, title: 'A', year: 2001 }, 'traktItem');
eq(P.traktItem({ ids: {} }, false), null, 'traktItem zonder id en titel');

// titels van Trakt → titels op de servers
const lib = { m5: { id: 'x5', title: 'Five' }, mT: { id: 'x6', title: 'Dune' }, s7: { id: 's7', title: 'Show' } };
const idx = { byTmdb: (s, tm) => (s ? ({ 7: lib.s7 }[tm]) : ({ 5: lib.m5 }[tm])) || null,
  byTitle: (s, ti, y) => (!s && ti === 'Dune' && Math.abs(y - 2021) <= 1 ? lib.mT : null) };
let hits = P.matchTrakt([{ isShow: false, tmdb: 5, title: 'Five', year: 2000 }, { isShow: true, tmdb: 7, title: 'Show', year: 2010 },
  { isShow: false, tmdb: 0, title: 'Dune', year: 2020 }, { isShow: false, tmdb: 99, title: 'Niet op een server', year: 2000 }, { isShow: false, tmdb: 5, title: 'Five', year: 2000 }], idx);
eq(hits.map((h) => h.type + ':' + h.item.id), ['movie:x5', 'series:s7', 'movie:x6'], 'koppelen op tmdb, dan titel en jaar; geen dubbele; onbekend valt weg');

ok(P.tooManyRemovals(11, 12), 'veel verwijderingen tegelijk');
ok(!P.tooManyRemovals(3, 4), 'weinig verwijderingen');
ok(!P.tooManyRemovals(11, 40), 'een kwart van een grote lijst mag');

// ---------- aansluiting (met stubs) ----------
async function integration() {
  const store = {};
  globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const timers = [];
  globalThis.setTimeout = (f, ms) => { timers.push({ f, ms }); return timers.length; };
  globalThis.clearTimeout = () => {};
  const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); while (timers.length) { const t0 = timers.shift(); await t0.f(); for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); } };

  const sets = { myList: {} };
  const calls = [];
  let traktList = [];
  const profile = { id: 'P1' };
  const handlers = {};
  const B = globalThis.B = {
    L: (s) => s, log: (a, b) => { if (process.env.DBG) console.log('LOG', a, b); }, emit: (e) => { (handlers[e] || []).forEach((f) => f()); }, on: (e, f) => { (handlers[e] = handlers[e] || []).push(f); return () => {}; },
    app: { profile, isKids: () => false },
    data: {
      profiles: [profile], mainSourceID: 'main', sources: [{ id: 'main' }, { id: 'srvB' }], sourceById: (id) => ({ id }), isMain: () => true,
      setList: () => Object.keys(sets.myList).filter((k) => sets.myList[k]).sort(),
      inSet: (f, k) => !!sets[f][k],
      toggleSet: (f, k, on) => { sets[f][k] = on; B.emit('profileData'); },
    },
    xs: {
      ready: () => true, version: 1, tmdbOf: (x) => (x && x.tmdb) || null, meta: (k) => (k === 'srvB|42' ? { k: 'movie', tmdb: 603 } : null),
      view: () => null, libs: () => [B.lib.lib], normTitle: (s) => String(s).toLowerCase(), looseNorm: (s) => String(s).toLowerCase(), yearOf: (x) => x.year || null,
      workKey: (type, x) => type + '|' + x.id,
    },
    lib: { version: 1, memo: (k, f) => f(), lib: { movies: [{ id: 'm603', title: 'The Matrix', tmdb: 603, year: 1999 }, { id: 'm1', title: 'Een', tmdb: 11, year: 2000 }, { id: 'm2', title: 'Twee', tmdb: 12 }, { id: 'm3', title: 'Drie', tmdb: 13 }, { id: 'm4', title: 'Vier', tmdb: 14 }, { id: 'm5', title: 'Vijf', tmdb: 15 }], series: [{ id: 's1', title: 'Serie', tmdb: 21 }] } },
    ui: { row: (t, cards) => ({ title: t, cards }) },
    screens: {
      homeKnownKeys: ['continue', 'top10', 'discovercats'], forYou: () => ({ popular: true, items: [{ type: 'movie', item: { id: 'base', title: 'Base' } }] }),
      homeRowTitle: (k) => 'T:' + k, posterCard: (item, type) => type + ':' + item.id, forYouDone: () => false, dedupeRow: (l) => l,
    },
    trakt: {
      isLoggedIn: () => true, allowed: () => true, refresh: () => Promise.resolve('r'),
      _get: (p, q, auth) => { calls.push(['GET', p]); if (p === '/sync/watchlist') return Promise.resolve(traktList);
        if (p.indexOf('recommendations/movies') > 0) return Promise.resolve([{ title: 'The Matrix', year: 1999, ids: { tmdb: 603 } }, { title: 'Een', year: 2000, ids: { tmdb: 11 } }]);
        if (p.indexOf('recommendations/shows') > 0) return Promise.resolve([{ title: 'Serie', ids: { tmdb: 21 } }]);
        if (p === '/movies/popular') return Promise.resolve([11, 12, 13, 14, 15].map((i) => ({ title: 'x' + i, ids: { tmdb: i } })));
        if (p === '/shows/popular') return Promise.resolve([{ title: 'Serie', ids: { tmdb: 21 } }]);
        return Promise.resolve([]); },
      _call: (method, p, body) => { calls.push([method, p, JSON.stringify(body)]);
        const add = p === '/sync/watchlist', ids = [].concat((body.movies || []).map((x) => ['movie', x.ids.tmdb]), (body.shows || []).map((x) => ['show', x.ids.tmdb]));
        ids.forEach(([ty, id]) => { traktList = traktList.filter((w) => !(w.type === ty && w[ty].ids.tmdb === id)); if (add) traktList.push({ type: ty, [ty]: { title: 'x', ids: { tmdb: id } } }); });
        return Promise.resolve({ status: 200 }); },
    },
  };
  B.p221 = undefined;
  (0, eval)(SRC);
  const W = B.b221, S = B.screens;
  ok(typeof W.sameTitleKeys === 'function' && typeof W.syncSoon === 'function', 'aansluiting aanwezig');
  eq(S.homeKnownKeys, ['continue', 'top10', 'traktPopular', 'discovercats'], 'rij Populair direct onder Top 10');
  eq(S.homeRowTitle('traktPopular'), 'Popular', 'titel van de rij');
  eq(S.homeRowTitle('top10'), 'T:top10', 'andere rijen ongemoeid');

  // punt 1: titel onder een andere server-id
  sets.myList = { 'srvB|42': true, 'main|tmdb-tv-21': true };
  eq(W.sameTitleKeys({ id: 'm603', tmdb: 603 }, 'movie'), ['srvB|42'], 'bibliotheekfilm herkent een sleutel van een andere server via catalogmeta');
  eq(W.sameTitleKeys({ id: 's1', tmdb: 21 }, 'series'), ['main|tmdb-tv-21'], 'bibliotheekserie herkent tmdb-sleutel');
  eq(W.sameTitleKeys({ id: 'm1', tmdb: 21 }, 'movie'), [], 'zelfde id maar andere soort: niet');
  eq(W.sameTitleKeys({ id: 'zz' }, 'movie'), [], 'zonder TMDB-id niets');

  // punt 2: sync, eerste keer samenvoegen
  sets.myList = { 'main|tmdb-movie-5': true };
  traktList = [{ type: 'movie', movie: { title: 'T', ids: { tmdb: 7 } } }];
  W.syncNow(); await flush();
  const posts = calls.filter((c) => c[0] === 'POST');
  ok(posts.some((c) => c[1] === '/sync/watchlist' && c[2].indexOf('"tmdb":5') > 0), 'nieuwe titel uit Mijn lijst naar Trakt');
  ok(sets.myList['main|tmdb-movie-7'] === true, 'nieuwe titel van Trakt in Mijn lijst, op de server die er al staat');
  let snap = JSON.parse(store['bingr.traktListSynced.v1']).p1;
  eq(snap.e.sort(), ['movie:5', 'movie:7'], 'snapshot bewaard');

  // verwijderd in Bingr → van Trakt; verwijderd op Trakt → uit Mijn lijst
  calls.length = 0;
  sets.myList['main|tmdb-movie-5'] = false;                       // Bingr haalt 5 weg
  traktList = [{ type: 'movie', movie: { title: 'x', ids: { tmdb: 5 } } }];  // Trakt heeft 5 nog, 7 is weg
  W.syncNow(); await flush();
  ok(calls.some((c) => c[1] === '/sync/watchlist/remove' && c[2].indexOf('"tmdb":5') > 0), 'verwijderd in Bingr gaat naar Trakt');
  ok(sets.myList['main|tmdb-movie-7'] === false, 'verwijderd op Trakt gaat uit Mijn lijst');
  snap = JSON.parse(store['bingr.traktListSynced.v1']).p1;
  eq(snap.e, [], 'snapshot leeg na verwijderen');

  const origGet = B.trakt._get;
  // Trakt-fout bij ophalen: niets veranderen
  calls.length = 0;
  const before = JSON.stringify(sets.myList);
  B.trakt._get = () => Promise.reject(new Error('net'));
  W.syncNow(); await flush();
  eq(JSON.stringify(sets.myList), before, 'bij een fout niets wijzigen');
  ok(!calls.some((c) => c[0] === 'POST'), 'bij een fout niets versturen');

  // zonder Trakt (of niet het hoofdprofiel): niets doen
  B.trakt._get = (p) => { calls.push(['GET', p]); return Promise.resolve([]); };
  B.trakt.isLoggedIn = () => false; calls.length = 0;
  W.syncNow(); await flush();
  eq(calls.length, 0, 'zonder Trakt geen aanroepen');
  B.trakt.isLoggedIn = () => true; B.trakt._get = origGet;

  // punt 4: Voor jou en Populair
  const fy0 = S.forYou(); await flush(); await new Promise((r) => setImmediate(r));
  const fy = S.forYou();
  eq(fy.items.slice(0, 3).map((h) => h.type + ':' + h.item.id), ['movie:m603', 'series:s1', 'movie:m1'], 'Voor jou begint met de Trakt-aanbevelingen (film, serie afwisselend), daarna de eigen logica');
  ok(fy.items.some((h) => h.item.id === 'base') && fy.popular === false, 'eigen logica vult aan, rij heet Voor jou');
  B.trakt.isLoggedIn = () => false;
  eq(S.forYou().items.map((h) => h.item.id), ['base'], 'zonder Trakt ongewijzigd');
  B.trakt.isLoggedIn = () => true;
  S.traktPopularRow(); await flush(); await new Promise((r) => setImmediate(r));
  const row = S.traktPopularRow();
  ok(row && row.title === 'Popular' && row.cards.length >= 4, 'rij Populair met Trakt');
  B.trakt.isLoggedIn = () => false;
  eq(S.traktPopularRow(), null, 'rij Populair zonder Trakt niet');
  B.trakt.isLoggedIn = () => true;
  // al bekeken titels vallen weg
  S.forYouDone = (type, x) => x.id === 'm1';
  ok(!S.forYou().items.some((h) => h.item.id === 'm1'), 'bekeken titels niet in Voor jou');
  // kinderprofiel: niets
  B.app.isKids = () => true;
  eq(S.traktPopularRow(), null, 'kinderprofiel krijgt geen Trakt-rijen');
}
integration().then(() => { console.log('build221: ' + n + ' controles ok'); }, (e) => { console.error(e); process.exit(1); });
