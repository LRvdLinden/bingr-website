'use strict';
// Build 196: Nieuwe aflevering over alle servers, zonder limiet, elke 2 uur (web/js/build195ui.js, met neppe B).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
global.window = globalThis;
const timers = [];
globalThis.setInterval = (f) => { timers.push(f); return 0; };
(0, eval)(fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'js', 'build195.js'), 'utf8'));
const B = globalThis.B;
const ep = (s, n) => ({ id: 'e' + s + n, season: s, number: n });
const eps = (s, n) => Array.from({ length: n }, (_, i) => ep(s, i + 1));
const srcA = { id: 'A' }, srcB = { id: 'B' };
const NSER = 60; // meer dan de oude grens van 40
const list = [];
const series = {}; // key -> serie
for (let i = 0; i < NSER; i++) {
  const src = i % 2 ? srcB : srcA, id = 's' + i;
  const s = { id, title: 'Serie ' + i, _src: i % 2 ? srcB : undefined };
  series[src.id + '|' + id] = s; list.push(src.id + '|' + id);
}
// dezelfde serie (titel) ook op server B, andere id
const twin = { id: 'twin', title: 'Serie 0', _src: srcB };
series['B|twin'] = twin; list.push('B|twin');
const watched = new Set(); // "sid:S-E"
let calls = [], fail = new Set(), now = 1e12, emitted = 0, progress = [];
const Date_now = Date.now; Date.now = () => now;
B.plan = { has: () => true }; B.noop = () => {}; B.log = () => {}; B.emit = (e) => { if (e === 'b195') emitted++; }; B.on = () => () => {};
B.L = (x) => x; B.lang = 'nl'; B.app = { profile: { id: 'p1' } }; B.store = { get: (k, d) => d, set: () => {} };
B.screens = { refreshMarks: () => {}, seriesWatchedCount: (s) => [...watched].filter((w) => w.startsWith(s.id + ':')).length,
  episodeWatched: (s, e) => watched.has(s.id + ':' + e.season + '-' + e.number), continueCards: () => [] };
B.data = { setList: () => list };
B.lib = { episodeCache: {}, episodes: (s) => {
  const ck = (s._src ? s._src.id.toLowerCase() + '|' : '') + s.id;
  if (B.lib.episodeCache[ck]) return Promise.resolve(B.lib.episodeCache[ck]);
  calls.push(ck);
  if (fail.has(s.id)) return Promise.resolve({ episodes: [], info: null });
  const r = { episodes: eps(1, 3), info: null }; B.lib.episodeCache[ck] = r; return Promise.resolve(r);
} };
B.xs = { tileFor: (k) => ({ type: 'series', item: series[k] }), split: (k) => ({ sid: k.split('|')[0], item: k.split('|')[1] }),
  keyOf: (x) => (x._src ? x._src.id : 'A') + '|' + x.id, listTiles: () => [], continueEntries: () => progress,
  sameWork: (t, a, b) => a.title === b.title };
globalThis.B.xs.isActive = () => true;
(0, eval)(fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'js', 'build195ui.js'), 'utf8'));
const S = B.screens;
const tick = () => new Promise((r) => setTimeout(r, 5));
const settle = async () => { for (let i = 0; i < 400; i++) await tick(); };

(async () => {
  list.forEach((k) => watched.add(series[k].id + ':1-1')); // overal S1E1 gezien, S1E2 overgeslagen niet: E2/E3 ongezien
  watched.add('s2:1-3'); // overgeslagen E2 voor laatst gekeken E3: geen nieuwe aflevering meer na E3
  fail.add('s4');
  S.refreshNewEpisodes();
  await settle();
  // hele lijst gecontroleerd (geen limiet), ook server B, behalve de mislukte serie die bij de volgende ronde opnieuw mag
  assert.strictEqual(calls.length, list.length, 'alle series opgehaald, geen limiet');
  const entries = S.newEpisodeEntries();
  const keys = entries.map((c) => c.key);
  assert(keys.includes('B|s1') && keys.includes('A|s0') && keys.includes('B|s59'), 'series van beide servers');
  assert(!keys.includes('A|s2'), 'laatst gekeken is de laatste aflevering: geen tegel');
  assert(!keys.includes('A|s4'), 'mislukte serie heeft nog geen afleveringen: geen tegel, rest gaat door');
  assert(!keys.includes('B|twin'), 'dezelfde serie op twee servers is één tegel');
  assert.strictEqual(entries.find((c) => c.key === 'A|s0').ep.number, 2, 'eerste ongeziene na laatst geziene');
  // binnen 2 uur geen nieuwe verzoeken
  calls = []; now += 119 * 60 * 1000; S.refreshNewEpisodes(); await settle();
  assert.strictEqual(calls.filter((c) => c !== 's4').length, 0, 'binnen 2 uur geen nieuwe verzoeken (behalve de mislukte serie na 10 min)');
  // na 2 uur wel, en een mislukking laat het laatste goede resultaat staan
  calls = []; now += 12 * 60 * 1000; fail.clear(); fail.add('s1');
  S.refreshNewEpisodes(); await settle();
  assert(calls.length >= list.length - 1, 'na 2 uur alles opnieuw');
  const after = S.newEpisodeEntries().map((c) => c.key);
  assert(after.includes('B|s1'), 'laatste goede lijst blijft bij een mislukking');
  assert(after.includes('A|s4'), 'eerder mislukte serie nu wel opgehaald');
  // voortgangstegel blokkeert alleen de eigen server
  progress = [{ type: 'series', x: series['A|s0'] }];
  const k2 = S.newEpisodeEntries().map((c) => c.key);
  assert(!k2.includes('A|s0'), 'voortgangstegel: geen nieuwe-afleveringtegel');
  assert(k2.includes('B|twin'), 'zelfde titel op een andere server wordt niet ten onrechte geblokkeerd');
  // banner: aantal ongeziene afleveringen na de laatst geziene, alleen bij nieuws
  assert.strictEqual(S.newEpisodeCount(series['A|s0']), 2, 'S1E1 gezien, E2 en E3 nieuw');
  assert.strictEqual(S.newEpisodeCount(series['B|s1']), 2);
  assert.strictEqual(S.newEpisodeCount(series['A|s2']), 0, 'niets na laatst gekeken: geen banner');
  assert.strictEqual(S.newEpisodeCount({ id: 'x', _key: 'k' }), 0, 'placeholder: geen banner');
  assert.strictEqual(S.newEpisodeCount({ id: 'zzz' }), 0, 'serie buiten Mijn lijst: geen banner');
  Date.now = Date_now;
  console.log('build196_test: ok');
})().catch((e) => { console.error(e); process.exit(1); });
