'use strict';
// Build 200: "bekeken" klopt met wat er nu bestaat (web/js/build200.js) en geldt over alle servers (watchkeys.js: tmdb, imdb,
// titel+jaar ±1, ook zonder TMDB-id). Draaien: node tools/test/build200_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '../../web/js');
global.window = globalThis;
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; },
  key: (i) => Object.keys(mem)[i] || null, get length() { return Object.keys(mem).length; } };
globalThis.document = { readyState: 'complete', hidden: false, visibilityState: 'visible', documentElement: { getAttribute: () => null, dir: 'ltr' }, addEventListener: () => {}, createElement: () => ({}) };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'nl-NL', onLine: true }, configurable: true });
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('core.js'); load('watchkeys.js'); load('build200.js');
const B = globalThis.B, WK = B.wk, P = B.b200;
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

// serie bekeken: alles wat nu bestaat
const seen = { '1-1': 1, '1-2': 1, '2-1': 1 };
const w = (e) => !!seen[e.season + '-' + e.number];
const E = (s, nr) => ({ season: s, number: nr });
eq(P.seriesWatched(true, [E(1, 1), E(1, 2), E(2, 1)], w), true, 'alles bekeken');
eq(P.seriesWatched(true, [E(1, 1), E(1, 2), E(2, 1), E(2, 2)], w), false, 'nieuwe aflevering: geen vinkje');
eq(P.seriesWatched(true, [E(1, 1), E(1, 2), E(2, 1), E(3, 1)], w), false, 'nieuw seizoen: geen vinkje');
eq(P.seriesWatched(true, [E(0, 1), E(1, 1), E(1, 2), E(2, 1)], w), true, 'special telt niet');
eq(P.seriesWatched(true, [E(0, 1), E(0, 2)], w), true, 'alleen specials onbekeken');
eq(P.seriesWatched(true, [], w), true, 'afleveringen onbekend: bewaarde sleutel geldt');
eq(P.seriesWatched(true, null, w), true);
eq(P.seriesWatched(false, [E(1, 1), E(1, 2), E(2, 1)], w), false, 'niet opgeslagen');
eq(P.seriesWatched(false, [], w), false);

// bekeken over servers: dezelfde titel op twee servers geeft dezelfde sleutels, ook zonder TMDB-id (titel + jaar, jaar ±1)
const a = { title: 'Dark', year: 2017, id: 'xv1', _src: { id: 'A' } }, b = { title: 'Dark (2017)', id: 'xv99', _src: { id: 'B' } };
eq(WK.showKeys(a), WK.showKeys(b), 'serie zonder tmdb: gelijke sleutels op twee servers');
eq(WK.movieKeys({ title: 'Heat', year: 1995 }), WK.movieKeys({ title: 'Heat [HD]', year: 1995 }), 'film zonder tmdb');
const stored = {}; WK.showKeys(a).forEach((k) => { stored[k] = 1; });
eq(!!WK.showHit((k) => !!stored[k], b), true, 'bekeken op A = bekeken op B');
eq(!!WK.showHit((k) => !!stored[k], { title: 'Dark', year: 2018 }), true, 'jaar +1 telt mee');
eq(!!WK.showHit((k) => !!stored[k], { title: 'Dark', year: 2019 }), false, 'jaar +2 niet');
const sTmdb = {}; WK.movieKeys({ title: 'Dune', year: 2021, tmdb: 438631 }).forEach((k) => { sTmdb[k] = 1; });
eq(!!WK.movieHit((k) => !!sTmdb[k], { title: 'Dune: Deel Een', year: 2021, tmdb: '438631' }), true, 'andere titel, zelfde tmdb');
eq(!!WK.movieHit((k) => !!sTmdb[k], { title: 'Dune', year: 2021 }), true, 'zonder tmdb: titel + jaar');
eq(!!WK.episodeHit((k) => !!(function () { const o = {}; WK.episodeKeys(a, 1, 2).forEach((x) => { o[x] = 1; }); return o; })()[k], b, 1, 2), true, 'aflevering over servers');

// seizoenstatus (seizoenkeuze)
eq(P.seasonState(6, 6), 'all'); eq(P.seasonState(4, 6), 'partial'); eq(P.seasonState(0, 6), 'none'); eq(P.seasonState(0, 0), 'none'); eq(P.seasonState(7, 6), 'all');

console.log('Build 200: ' + n + ' controles, 0 fout');
