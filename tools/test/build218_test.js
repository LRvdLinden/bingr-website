'use strict';
// Build 218: genremenu toont direct de bekende genres; titels van de lijst in beeld gaan voor bij TMDB (agerating.js: prioritize),
// licht voortgangssignaal (genreProgress) en de handtekening van het menu (genrefilterui.js). Draaien: node tools/test/build218_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = globalThis;
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const events = {}, queried = [];
const B = globalThis.B = {
  on(e, f) { (events[e] = events[e] || []).push(f); return () => {}; },
  emit(e) { (events[e] || []).forEach((f) => f()); },
  debounce(f) { return f; },
  whenQuiet(f) { f(); },
  has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); },
  int(x) { const v = parseInt(x, 10); return Number.isNaN(v) ? null : v; },
  parseTitle(t) { return { title: t, year: null }; },
  query(u, q) { return u + '?' + q.map((p) => p.join('=')).join('&'); },
  parental: { isKidsGroup() { return false; }, minimumAge() { return null; } },
  account: { serverKey: () => 'k' },
  idb: { get: () => Promise.resolve(null), set: () => Promise.resolve() },
  http(url) {
    const m = /query=([^&]+)/.exec(url);
    if (m) { queried.push(decodeURIComponent(m[1])); return Promise.resolve({ status: 200, json: { results: [{ id: queried.length, genre_ids: [28] }] } }); }
    return Promise.resolve({ status: 200, json: { results: [] } });
  },
};
(0, eval)(fs.readFileSync(path.join(__dirname, '../../web/js/agerating.js'), 'utf8'));
const AR = B.ageRatings;
let progress = 0; B.on('genreProgress', () => { progress++; });

(async () => {
  const mk = (t) => ({ title: t, year: 2020, group: 'x', rating: 1 });
  const raw = { movies: ['A', 'B', 'C', 'D', 'E', 'F'].map(mk), series: [] };
  // titels uit de lijst in beeld (E, F) gaan voor op de rest van de bibliotheek
  AR.prioritize([{ title: 'E', year: 2020, isShow: false }, { title: 'F', year: 2020, isShow: false }], raw);
  await new Promise((r) => setTimeout(r, 400));
  eq(queried.slice(0, 2), ['E', 'F'], 'lijst in beeld eerst');
  eq(queried.slice().sort(), ['A', 'B', 'C', 'D', 'E', 'F'], 'daarna de rest, alles één keer');
  eq(AR.cached('E', 2020, false).genres, [28], 'genres direct in de cache');
  ok(progress > 0, 'genreProgress gemeld');
  // al gecachete titels worden niet opnieuw opgezocht
  const before = queried.length;
  AR.prioritize([{ title: 'E', year: 2020, isShow: false }], raw);
  await new Promise((r) => setTimeout(r, 100));
  eq(queried.length, before, 'cache wordt niet opnieuw opgevraagd');
  // een tweede prioritering terwijl er al een run loopt: nieuwe titels gaan vooraan
  const raw2 = { movies: ['G', 'H', 'I', 'J'].map(mk), series: [] };
  AR.prioritize([], raw2);
  AR.prioritize([{ title: 'J', year: 2020, isShow: false }], raw2);
  await new Promise((r) => setTimeout(r, 400));
  eq(queried.slice(before)[0], 'J', 'nieuwe prioriteit gaat voor');

  // menu: handtekening verandert alleen als er iets te tekenen valt
  B.ui = { h() {}, isPhone() { return false; } }; B.L = (x) => x;
  B.genreFilter = require('../../web/js/genrefilter.js');
  (0, eval)(fs.readFileSync(path.join(__dirname, '../../web/js/genrefilterui.js'), 'utf8'));
  const sg = B.genreFilterUI.signature;
  const o1 = [{ key: 'action', count: 3, on: false }, { key: 'comedy', count: 2, on: true }];
  eq(sg(o1, ['comedy'], true), 'action:3,comedy:2*|comedy|1', 'handtekening');
  ok(sg(o1, ['comedy'], true) !== sg(o1, ['comedy'], false), 'aanvullen-regel telt mee');
  ok(sg(o1, [], false) !== sg([{ key: 'action', count: 4, on: false }, o1[1]], [], false), 'ander aantal = opnieuw tekenen');
  eq(sg(o1.slice(), ['comedy'], true), sg(o1, ['comedy'], true), 'zelfde = niet opnieuw tekenen');
  console.log('build218_test: ' + n + ' controles ok');
  function ok(c, m) { assert.ok(c, m); n++; }
})().catch((e) => { console.error(e); process.exit(1); });
