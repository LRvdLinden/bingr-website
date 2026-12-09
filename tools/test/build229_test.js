// Build 229: BingrTV in het gewone profiel (myList, progress, watched met server-id "bingrtv"): de sync bewaart ze, de
// opruimregels gooien ze nooit weg en BingrTV wordt nergens als server behandeld. Draaien: node tools/test/build229_test.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '../../web/js');
global.window = globalThis;
globalThis.document = { readyState: 'complete', hidden: false, addEventListener: () => {}, createElement: () => ({}) };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, key: () => null, length: 0 };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'nl-NL', onLine: true }, configurable: true });
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('core.js');
load('syncmerge.js');
const B = globalThis.B, SM = B.syncMerge;
const ID = '0a1b2c3d-0000-4000-8000-000000000001', V = '0a1b2c3d-0000-4000-8000-0000000000e2';
const now = Date.now(), iso = (t) => new Date(t).toISOString();
const lk = 'bingrtv|bingrtv:' + ID, wk = 'bingrtv|bingrtv:' + V, pk = 'bingrtv:' + V;
{
  // server -> model -> server: sleutels, voortgang (met show/season/episode) en gezien blijven staan
  const server = {
    myList: [{ id: lk, at: iso(now - 1000) }, { id: 'srv1|55', at: iso(now - 2000) }],
    watched: [{ id: wk, at: iso(now - 500) }],
    progress: { [pk]: { position: 300, duration: 1000, fraction: 0.3, updatedAt: iso(now - 100), title: 'Kerst S1 E2', playlistID: 'bingrtv', show: ID, season: 1, episode: 2 } },
    removed: { myList: {}, watched: {}, progress: {}, history: {} }
  };
  const st = SM.normalize(SM.parseState(server));
  assert.ok(st.sets.myList[lk] && st.sets.myList[lk].on, 'myList-sleutel van BingrTV blijft staan (ook zonder server met dat id)');
  assert.ok(st.sets.watched[wk] && st.sets.watched[wk].on, 'watched-sleutel blijft staan');
  const pe = st.progress[pk].v;
  assert.strictEqual(pe.playlistID, 'bingrtv'); assert.strictEqual(pe.show, ID); assert.strictEqual(pe.season, 1); assert.strictEqual(pe.episode, 2);
  const out = SM.toJSON(server, st);
  assert.deepStrictEqual(out.myList.map((x) => x.id).sort(), [lk, 'srv1|55'].sort());
  assert.deepStrictEqual(out.watched.map((x) => x.id), [wk]);
  const p = out.progress[pk];
  assert.strictEqual(p.playlistID, 'bingrtv'); assert.strictEqual(p.show, ID); assert.strictEqual(p.season, 1); assert.strictEqual(p.episode, 2);
  assert.strictEqual(p.position, 300); assert.ok(Math.abs(p.fraction - 0.3) < 1e-9); assert.ok(Math.abs(p.duration - 1000) < 1e-6);
  assert.strictEqual(p.title, 'Kerst S1 E2');
}
{
  // verwijderen komt door via removed (nieuwste at wint)
  const server = { myList: [{ id: lk, at: iso(now - 5000) }], removed: { myList: { [lk]: iso(now - 1000) } } };
  const st = SM.normalize(SM.parseState(server));
  assert.ok(!st.sets.myList[lk].on, 'verwijdering is nieuwer');
  const out = SM.toJSON(server, st);
  assert.ok(!out.myList.some((x) => x.id === lk) && out.removed.myList[lk], 'verwijdering staat in removed.myList');
}
{
  // voortgang zonder extra velden (andere app) blijft zoals hij was
  const st = SM.normalize(SM.parseState({ progress: { m1: { position: 10, duration: 100, fraction: 0.1, updatedAt: iso(now), title: 'Film', playlistID: 'srv1' } } }));
  const p = SM.toJSON({}, st).progress.m1;
  assert.ok(!('show' in p) && !('season' in p) && !('episode' in p));
}
// bronnen: bingrtv-sleutels worden nergens als server of tegel uit een catalogus behandeld
const rd = (f) => fs.readFileSync(path.join(WEB, f), 'utf8');
const xs = rd('xs.js');
assert.ok(/lower\(p\.sid\) === 'bingrtv'\) return true/.test(xs), 'xs.external: bingrtv-sleutels horen bij geen server (geen zoeken/remap/catalogmeta)');
assert.ok(/lower\(pe\.e\.playlistID \|\| ''\) === 'bingrtv'\) return;/.test(xs), 'Verder kijken van andere servers slaat bingrtv-voortgang over');
assert.ok(/!\/\^bingrtv\\\|\/i\.test/.test(rd('build221.js')), 'Trakt-kijklijst neemt bingrtv-sleutels niet mee');
assert.ok(!/bingr\.web\.bingrtv\.local|LOCAL_KEY/.test(rd('build226ui.js').replace(/X\.LOCAL_KEY/g, '')), 'geen lokale opslag meer in de UI');
// de migratie leest en wist de oude lokale opslag precies één keer
const ui = rd('build226ui.js');
assert.ok(/B\.store\.del\(X\.LOCAL_KEY\)/.test(ui) && /B\.store\.set\(X\.MIGRATED_KEY/.test(ui) && /if \(B\.store\.get\(X\.MIGRATED_KEY, false\)\) return false/.test(ui));
console.log('build229_test: ok');
