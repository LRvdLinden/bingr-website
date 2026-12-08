// Build 225: gelijke catalogus niet opnieuw verwerken (SHA-256 per gedownloade lijst) en een veranderde catalogus pas
// toepassen als je niet kijkt of in Live TV zit. Pure logica (web/js/build225.js) en de keten Xtream.library →
// Lib.refresh met een neppe server en een nep-browser (zoals bigserver_test.js; de Worker ontbreekt, dus B.parsePicked
// leest op de hoofdthread).
// Draaien: node tools/test/build225_test.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '../../web/js');

const ls = new Map();
global.window = globalThis;
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k), key: (i) => [...ls.keys()][i], get length() { return ls.size; } };
const docListeners = {}, winListeners = {};
globalThis.document = { readyState: 'complete', hidden: false, visibilityState: 'visible', documentElement: { getAttribute: () => null }, addEventListener: () => {}, createElement: () => ({}) };
globalThis.addEventListener = (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); };
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'nl-NL', onLine: true }, configurable: true });
globalThis.setInterval = () => 0;   // geen herhalende timers (de wachtrij wordt hier met de hand geleegd)
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('core.js');
const B = globalThis.B;
B.L = (k, ...a) => { let i = 0; return String(k).replace(/%(d|s|@)/g, () => String(a[i++])); };
load('jsonpick.js'); load('language.js');
let hidden = { 'Films 2': true };
B.data = { customization: () => ({}), ageLimit: () => null, strict: () => false, shared: (k, d) => d, lockedGroups: () => [], hiddenCategoryNames: () => hidden, secret: () => 'pw', sources: [{ id: 'SRC-1', kind: 'Xtream Codes' }] };
B.media = { isMediaServer: () => false };
load('build178.js'); load('build225.js'); load('providers.js'); load('library.js');
const Lib = B.lib, P = B.providers, X = B.b225;

(async () => {
  // MARK: pure logica
  assert.strictEqual(await X.sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256 testvector');
  assert.strictEqual(await X.sha256(null), null);
  assert.strictEqual(X.signature({ 3: true, 1: true, 20: true }), '1,20,3');
  assert.strictEqual(X.signature(null), '');
  const part = (c, l, s) => ({ c, l, s: s || '' });
  const parts = () => ({ live: part('a', 'b'), movie: part('c', 'd', '1,2'), series: part('e', 'f') });
  const rec = X.makeRecord('cfg', parts());
  assert.strictEqual(rec.v, X.VERSION);
  assert.ok(X.allSame(rec, 'cfg', parts()), 'alles gelijk');
  assert.ok(!X.allSame(rec, 'cfg2', parts()), 'andere instellingen');
  assert.ok(!X.allSame(null, 'cfg', parts()) && !X.allSame(rec, null, parts()) && !X.allSame(rec, 'cfg', null), 'geen record of geen hash');
  for (const k of ['live', 'movie', 'series']) {
    for (const f of ['c', 'l', 's']) { const p = parts(); p[k][f] = 'x'; assert.ok(!X.allSame(rec, 'cfg', p), 'andere ' + f + ' van ' + k); }
    const p = parts(); p[k] = null; assert.ok(!X.allSame(rec, 'cfg', p), 'geen hash voor ' + k);
    assert.strictEqual(X.makeRecord('cfg', Object.assign(parts(), { [k]: null })), null, 'geen record zonder hash');
  }
  assert.ok(!X.allSame(Object.assign({}, rec, { v: X.VERSION + 1 }), 'cfg', parts()), 'andere omzettingsversie');
  assert.ok(X.busy({ parts: ['live'] }, false) && X.busy({ parts: ['guide', 'Sport'] }, false) && X.busy({ parts: ['home'] }, true));
  assert.ok(!X.busy({ parts: ['home'] }, false) && !X.busy({ parts: [] }, false) && !X.busy(null, false) && !X.busy({ parts: ['movies'] }, false));
  const q = X.makeQueue();
  assert.strictEqual(q.take(false), null);
  q.put(1); q.put(2);
  assert.strictEqual(q.take(true), null, 'bezig: blijft wachten');
  assert.ok(q.has());
  assert.strictEqual(q.take(false), 2, 'de laatste wint');
  assert.ok(!q.has() && q.take(false) === null);
  // bewaren: pas na het bewaren, begin haalt het oude record weg
  await B.idb.set('libhash:T', rec);
  assert.deepStrictEqual((await X.load('T')).cfg, 'cfg');
  await X.begin('T');
  assert.strictEqual(await X.load('T'), null, 'begin: record weg');
  let release; const slow = new Promise((r) => { release = r; });
  const cm = X.commit('T', rec, slow);
  await new Promise((r) => setImmediate(r));
  assert.strictEqual(await X.load('T'), null, 'nog niet bewaard: geen record');
  release(); await cm;
  assert.ok(await X.load('T'), 'bewaard: record');
  await X.commit('T', null, Promise.resolve());
  assert.ok(await X.load('T'), 'commit zonder hash laat niets achter te komen of weg te gaan');
  await B.idb.set('libhash:T', { v: 0, k: {} });
  assert.strictEqual(await X.load('T'), null, 'oude versie telt niet');

  // MARK: neppe server
  const N = 300;
  const mk = () => ({
    get_live_categories: JSON.stringify([{ category_id: '1', category_name: 'Zenders 1' }]),
    get_vod_categories: JSON.stringify([{ category_id: '1', category_name: 'Films 1' }, { category_id: '2', category_name: 'Films 2' }]),
    get_series_categories: JSON.stringify([{ category_id: '1', category_name: 'Series 1' }]),
    get_live_streams: JSON.stringify(Array.from({ length: N }, (_, i) => ({ stream_id: 100 + i, name: 'Zender ' + i, category_id: '1', epg_channel_id: 'c' + i }))),
    get_vod_streams: JSON.stringify(Array.from({ length: N }, (_, i) => ({ stream_id: 500 + i, name: 'Film ' + i + ' (2020)', category_id: String(1 + i % 2), container_extension: 'mkv' }))),
    get_series: JSON.stringify(Array.from({ length: N }, (_, i) => ({ series_id: 900 + i, name: 'Serie ' + i, category_id: '1' })))
  });
  let TEXT = mk(), failSeries = false;
  const action = (url) => new URL(url).searchParams.get('action') || '';
  B.http = (url, opt) => {
    const a = action(url);
    if (!a) { const t = JSON.stringify({ user_info: { auth: 1 }, server_info: {} }); return Promise.resolve({ status: 200, text: t, json: JSON.parse(t) }); }
    if (a === 'get_series' && failSeries) return Promise.resolve({ status: 500, text: '', json: null });
    const t = TEXT[a] || '[]';
    return Promise.resolve({ status: 200, text: t, json: opt && opt.noJSON ? null : JSON.parse(t) });
  };
  B.getJSON = (url) => B.http(url).then((r) => r.json);
  let parses = 0;
  const realParse = B.parsePicked;
  B.parsePicked = (t, spec) => { parses++; return realParse(t, spec); };
  const src = { id: 'SRC-1', kind: 'Xtream Codes', serverURL: 'https://iptv.example.test', username: 'u' };
  Lib.source = src;
  const libraryOf = (prev) => new P.Xtream(src, 'pw').library({ prev, hidden: Lib.hiddenTest(Lib.contextFor(src)) });

  // MARK: Xtream.library
  let lib1 = await libraryOf(null);
  assert.strictEqual(parses, 3, 'eerste import leest drie lijsten');
  assert.ok(lib1._hash && lib1._hash.k.live.c && lib1._hash.k.movie.l && lib1._hash.k.series.s !== undefined, 'vingerafdruk van de import');
  assert.ok(!Object.keys(lib1).includes('_hash'), 'vingerafdruk wordt niet mee bewaard');
  assert.strictEqual(lib1.channels.length, N);
  assert.strictEqual(lib1.movies.length, N / 2, 'verborgen categorie niet ingelezen');
  assert.strictEqual(lib1._hash.k.movie.s, '2', 'handtekening van de verborgen categorieën');
  assert.ok(!JSON.stringify(lib1._hash).includes('iptv.example') && !JSON.stringify(lib1._hash).includes('pw'), 'geen adres of wachtwoord in het record');
  const rec1 = lib1._hash;

  parses = 0;
  const same = await libraryOf(rec1);
  assert.strictEqual(same.unchanged, true, 'gelijk = niets verwerkt');
  assert.strictEqual(parses, 0, 'geen enkele lijst gelezen');
  assert.strictEqual(same.channels, undefined);

  // één film anders: alles wordt gelezen (de vastgehouden lijsten ook) en de uitkomst klopt
  TEXT = mk(); TEXT.get_vod_streams = TEXT.get_vod_streams.replace('Film 4 ', 'Film vier ');
  parses = 0;
  const lib2 = await libraryOf(rec1);
  assert.ok(!lib2.unchanged && parses === 3, 'één lijst anders: alles lezen (' + parses + ')');
  assert.strictEqual(lib2.channels.length, N); assert.strictEqual(lib2.series.length, N);
  assert.ok(lib2.movies.some((m) => m.title === 'Film vier'), 'nieuwe titel');
  assert.notStrictEqual(lib2._hash.k.movie.l, rec1.k.movie.l);
  assert.strictEqual(lib2._hash.k.live.l, rec1.k.live.l, 'andere lijsten houden hun hash');

  // een categorie anders benoemd
  TEXT = mk(); TEXT.get_live_categories = TEXT.get_live_categories.replace('Zenders 1', 'Zenders A');
  parses = 0;
  assert.ok(!(await libraryOf(rec1)).unchanged, 'categorienaam anders');

  // verborgen categorieën anders: opnieuw (andere handtekening)
  TEXT = mk(); hidden = { 'Films 1': true };
  parses = 0;
  const lib3 = await libraryOf(rec1);
  assert.ok(!lib3.unchanged, 'andere verborgen categorieën'); assert.strictEqual(lib3._hash.k.movie.s, '1');
  hidden = { 'Films 2': true };

  // series mislukt: nooit "gelijk", geen vingerafdruk
  failSeries = true; parses = 0;
  const lib4 = await libraryOf(rec1);
  assert.ok(!lib4.unchanged && !lib4._hash, 'mislukte lijst: geen overslaan, geen record');
  assert.strictEqual(lib4.fetch.series.status, 'failed');
  failSeries = false;

  // ander wachtwoord (stream-URL's veranderen): opnieuw
  parses = 0;
  const x2 = new P.Xtream(src, 'ander');
  assert.ok(!(await x2.library({ prev: rec1, hidden: Lib.hiddenTest(Lib.contextFor(src)) })).unchanged, 'andere instellingen');

  // zonder WebCrypto: niets overslaan en geen record
  const cd = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  parses = 0;
  const lib5 = await libraryOf(rec1);
  assert.ok(!lib5.unchanged && !lib5._hash && parses === 3, 'zonder crypto.subtle gewoon verwerken');
  Object.defineProperty(globalThis, 'crypto', cd);

  // MARK: Lib.refresh (actieve server): gelijk, veranderd, wachtrij
  TEXT = mk();
  let events = 0;
  B.on('library', () => { events++; });
  Lib.raw = lib1; Lib.raw.epg = {}; Lib.epgURLTest = null;
  await Lib.applyFilters(true);
  await B.idb.setBig('lib:SRC-1', { at: 1, lib: lib1 }, 'lib', 'arrays');
  await B.idb.set('libhash:SRC-1', rec1);
  const base = Lib.raw;
  events = 0; parses = 0;
  let o = { auto: true };
  await Lib.refresh(src, null, o);
  assert.strictEqual(o.unchanged, true, 'refresh: gelijk');
  assert.strictEqual(Lib.raw, base, 'bibliotheek blijft dezelfde');
  assert.strictEqual(events, 0, 'niets opnieuw getekend'); assert.strictEqual(parses, 0);
  assert.strictEqual(Lib.loading, false);

  // handmatig: de controle wordt genegeerd
  parses = 0; events = 0;
  o = {};
  await Lib.refresh(src, null, o);
  assert.ok(!o.unchanged && parses === 3, 'handmatig verwerkt alles opnieuw');
  assert.notStrictEqual(Lib.raw, base); assert.ok(events >= 1, 'handmatig tekent opnieuw');
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(await X.load('SRC-1'), 'record na het bewaren');
  const base2 = Lib.raw;

  // veranderde catalogus terwijl je in de tv-gids zit: wacht, en komt erbij als je weg bent
  TEXT = mk(); TEXT.get_live_streams = TEXT.get_live_streams.replace('Zender 5"', 'Zender vijf"');
  B.ui = { router: { current: { parts: ['live'] } } };
  events = 0;
  o = { auto: true };
  await Lib.refresh(src, null, o);
  assert.strictEqual(o.deferred, true); assert.strictEqual(Lib.raw, base2, 'tv-gids: oude bibliotheek blijft');
  assert.strictEqual(events, 0); assert.ok(Lib.pendingApply());
  assert.strictEqual(Lib.flushPending(), false, 'nog in Live TV');
  B.ui.router.current = { parts: ['home'] };
  B.player = { current: { id: 1 } };
  assert.strictEqual(Lib.flushPending(), false, 'speler open: wachten');
  B.player = { current: null };
  assert.strictEqual(Lib.flushPending(), true, 'weg uit Live TV: toepassen');
  await new Promise((r) => setTimeout(r, 30));
  assert.notStrictEqual(Lib.raw, base2); assert.ok(events >= 1 && !Lib.pendingApply());
  assert.ok(Lib.raw.channels.some((c) => c.name === 'Zender vijf'), 'nieuwe zender erin');

  // twee veranderingen na elkaar tijdens het kijken: alleen de laatste wordt toegepast
  B.ui.router.current = { parts: ['live'] };
  TEXT = mk(); TEXT.get_live_streams = TEXT.get_live_streams.replace('Zender 6"', 'Zender zes"');
  await Lib.refresh(src, null, { auto: true });
  TEXT = mk(); TEXT.get_live_streams = TEXT.get_live_streams.replace('Zender 7"', 'Zender zeven"');
  await Lib.refresh(src, null, { auto: true });
  B.ui.router.current = { parts: ['home'] };
  assert.strictEqual(Lib.flushPending(), true);
  assert.ok(Lib.raw.channels.some((c) => c.name === 'Zender zeven') && !Lib.raw.channels.some((c) => c.name === 'Zender zes'), 'laatste wint');
  await new Promise((r) => setTimeout(r, 30));

  // een andere server gekozen tijdens het wachten: de wachtende catalogus vervalt
  B.ui.router.current = { parts: ['live'] };
  TEXT = mk(); TEXT.get_live_streams = TEXT.get_live_streams.replace('Zender 8"', 'Zender acht"');
  await Lib.refresh(src, null, { auto: true });
  assert.ok(Lib.pendingApply());
  await Lib.select({ id: 'SRC-9', kind: 'Xtream Codes', serverURL: 'https://anders.example.test', username: 'u' }, false).catch(() => {});
  B.ui.router.current = { parts: ['home'] };
  assert.strictEqual(Lib.flushPending(), false, 'andere server: niet toepassen');
  assert.ok(!Lib.pendingApply());

  console.log('build225_test: alles goed');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
