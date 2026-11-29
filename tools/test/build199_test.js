'use strict';
// Build 199: de "Nieuwe aflevering"-tegel speelt altijd af (web/js/build199.js): route en aflevering zoeken, plus de klik in
// build195ui.js (afspelen via de eigen server van de serie, terugval op de seriepagina). Draaien: node tools/test/build199_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = globalThis;
globalThis.B = {};
(0, eval)(fs.readFileSync(path.join(__dirname, '../../web/js/build199.js'), 'utf8'));
const P = globalThis.B.b199;
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };

eq(P.route(true, true, false, false), 'play');
eq(P.route(true, false, false, false), 'open');
eq(P.route(false, true, false, false), 'open');
eq(P.route(true, true, true, false), 'open', 'vergrendeld: seriepagina (pincode)');
eq(P.route(true, true, false, true), 'open', 'leeftijdsgrens: seriepagina (classificatie)');
eq(P.route(false, false, false, false), 'open');

const eps = [{ id: 'a', season: 1, number: 1 }, { id: 'b', season: 1, number: 2 }, { id: 'c', season: 2, number: 1 }, { id: 'd', season: 2, number: 1 }];
eq(P.find(eps, 2, 1).id, 'c');
eq(P.find([{ id: 'x9', season: 1, number: 2 }], 1, 2).id, 'x9');
eq(P.find(eps, 3, 1), null);
eq(P.find([], 1, 1), null);
eq(P.find(null, 1, 1), null);

// de klik: een tegel van een andere server speelt rechtstreeks, zonder de actieve server te wisselen
function setup(opts) {
  const played = [], routed = [], handlers = {};
  const fresh = { id: 'S1', title: 'Serie', _src: { id: 'srv-b' }, episodes: [{ id: 'e1', season: 1, number: 1, _src: { id: 'srv-b' } }, { id: 'e2', season: 1, number: 2, _src: { id: 'srv-b' } }] };
  globalThis.B = {
    b199: P, b195: { label: () => 'S1E2', next: () => fresh.episodes[1], entries: (c) => c, dismissKey: () => 'k', count: () => 1, ordered: (e) => e },
    screens: { continueCards: () => [], posterCard: () => ({ addEventListener: (t, f) => { handlers[t] = f; } }), seriesWatchedCount: () => 1, episodeWatched: () => false, titleLink: (t, x) => '#/title/' + t + '/' + x.id + '?s=' + x._src.id, refreshMarks: () => {}, },
    data: { setList: () => [], ageLimit: () => (opts.limited ? 12 : null) }, lib: { episodeCache: {}, episodes: () => Promise.resolve({ episodes: [] }) },
    xs: { tileFor: () => null, keyOf: (s) => 'srv-b|' + s.id, continueEntries: () => [], sameWork: () => false, split: null },
    plan: { has: () => true }, app: { profile: { id: 'p' } }, store: { get: () => ({}), set: () => {} },
    b176ui: { isLocked: () => !!opts.locked },
    player: { episodeItem: (e, s) => ({ id: e.id, _src: e._src || s._src }), playVOD: (item, ctx) => played.push([item, ctx]) },
    ui: { router: { go: (p) => routed.push(p) }, toast: () => {} },
    L: (x) => x, lang: 'nl', log: () => {}, noop: () => {}, emit: () => {}, on: () => {}, store2: null,
  };
  globalThis.B.screens.continueCards = () => [];
  globalThis.setInterval = () => 0;
  (0, eval)(fs.readFileSync(path.join(__dirname, '../../web/js/build195ui.js'), 'utf8'));
  // laat de kandidaat uit de gedeelde scan komen
  globalThis.B.xs.tileFor = (k) => ({ type: 'series', item: fresh });
  globalThis.B.data.setList = () => ['srv-b|S1'];
  const cards = globalThis.B.screens.continueCards(20);
  return { played, routed, handlers, cards };
}
for (const [name, opts, expectPlay] of [['andere server speelt', {}, true], ['vergrendeld opent seriepagina', { locked: true }, false], ['leeftijdsgrens opent seriepagina', { limited: true }, false]]) {
  const t = setup(opts);
  eq(t.cards.length, 1, name + ': een tegel');
  t.handlers.click({ defaultPrevented: false, button: 0, preventDefault() {}, stopImmediatePropagation() {} });
  if (expectPlay) {
    eq(t.played.length, 1, name); eq(t.played[0][0].id, 'e2', name + ': de aflevering van de tegel'); eq(t.played[0][0]._src.id, 'srv-b', name + ': eigen server');
    eq(t.played[0][1].resume, 0, name + ': vanaf het begin'); eq(t.routed.length, 0, name);
  } else { eq(t.played.length, 0, name); eq(t.routed.length, 1, name + ': seriepagina'); }
}
console.log('Build 199: ' + n + ' controles, 0 fout');
