// Build 154: gezien over alle servers en betrouwbare Trakt-sync (contract docs/ACCOUNT.md van iptv-ios-appletv, sectie
// Build 154). Leest de gedeelde testgevallen uit ../iptv-ios-appletv/docs/watched_keys_cases.json als die repo ernaast
// staat, anders de kopie tools/test/watched_keys_cases.json (bron: iptv-ios-appletv/docs/watched_keys_cases.json, niet
// hier aanpassen). Draaien: node tools/test/watched_test.js
'use strict';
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
load('core.js');
load('watchkeys.js');
const B = globalThis.B, WK = B.wk;
const sibling = path.join(__dirname, '../../../iptv-ios-appletv/docs/watched_keys_cases.json');
const CASES = JSON.parse(fs.readFileSync(fs.existsSync(sibling) ? sibling : path.join(__dirname, 'watched_keys_cases.json'), 'utf8'));

// MARK: gedeelde gevallen
CASES.norm.forEach(([t, n]) => assert.strictEqual(WK.norm(t), n, 'norm ' + t));
CASES.clean.forEach(([t, title, year]) => { const p = B.parseTitle(t); assert.strictEqual(p.title, title, 'clean ' + t); assert.strictEqual(p.year, year, 'jaar ' + t); });
CASES.movieKeys.forEach((c) => assert.deepStrictEqual(WK.movieKeys(c), c.keys, 'film ' + c.title));
CASES.episodeKeys.forEach((c) => assert.deepStrictEqual(WK.episodeKeys({ title: c.show, year: c.year, tmdb: c.tmdb, imdb: c.imdb }, c.season, c.episode), c.keys, 'aflevering ' + c.show));
CASES.showKeys.forEach((c) => assert.deepStrictEqual(WK.showKeys({ title: c.show, year: c.year, tmdb: c.tmdb, imdb: c.imdb }), c.keys, 'serie ' + c.show));
CASES.lookup.forEach((c, i) => {
  const set = new Set(c.stored);
  assert.strictEqual(!!WK.movieHit((k) => set.has(k), c), c.watched, 'lookup ' + i + ' ' + JSON.stringify(c));
});
// nieuwste gebeurtenis over alle kandidaatsleutels wint (watched vóór removed bij gelijke tijd, zoals parseSetField)
CASES.latest.forEach((c, i) => {
  const m = {};
  Object.keys(c.watched || {}).forEach((k) => { m[k] = { at: c.watched[k], on: true }; });
  Object.keys(c.removed || {}).forEach((k) => { if (!m[k] || c.removed[k] > m[k].at) m[k] = { at: c.removed[k], on: false }; });
  assert.strictEqual(WK.latest((k) => m[k] || null, [], WK.movieKeys(c)), c.result, 'latest ' + i);
});
console.log('gedeelde gevallen: ' + ['norm', 'clean', 'movieKeys', 'episodeKeys', 'showKeys', 'lookup', 'latest'].map((k) => CASES[k].length + ' ' + k).join(', '));

// MARK: account (sync.js): schrijven, lezen, uitvinken, serie gezien, migratie, grootte
B.L = (k) => k;
const puts = [];
let server = {};
B.account = { isSignedIn: () => true, userId: () => 'u1', getState: () => Promise.resolve(JSON.parse(JSON.stringify(server))),
  putState: (n, d) => { puts.push({ n, d: JSON.parse(JSON.stringify(d)) }); return Promise.resolve(B.iso()); }, readProfiles: () => Promise.resolve([]), serverKey: () => 'cid' };
B.pin = { parse: () => null, valid: () => false, make: () => Promise.resolve(null) };
B.noSyncWorker = true;
load('syncmerge.js');
load('sync.js');
const D = B.data, SM = B.syncMerge;
D.loadProfileState('p1');
const dune = { id: 'xv1', title: 'Dune', year: 2021, tmdb: 438631, imdbID: 'tt1160419' };
D.setMovieWatched(dune, true);
// zelfde film op een andere server (ander id, geen ids, ander jaar ±1): gezien
assert.ok(D.movieWatched({ id: 'xv999', title: 'Dune', year: 2022 }), 'andere server, titel + jaar ±1');
assert.ok(D.movieWatched({ id: 'xv998', title: 'Duin', year: 1990, tmdb: '438631' }), 'andere server, tmdb');
assert.ok(!D.movieWatched({ id: 'xv997', title: 'Dune', year: 2024 }), 'ander jaar');
// uitvinken (vanaf de andere server): de id-sleutel en alle inhoudssleutels in removed, met dezelfde tijd
// uitvinken op een server zonder ids: zijn eigen (titel)sleutels, ook de gevonden met jaar ±1 (in removed); de tmdb-sleutel
// van de andere kopie blijft staan, maar de nieuwste gebeurtenis over alle sleutels is nu de verwijdering
D.setMovieWatched({ id: 'xv999', title: 'Dune', year: 2022 }, false);
assert.ok(!D.movieWatched({ id: 'xv999', title: 'Dune', year: 2022 }), 'uitgevinkt waar het uitgevinkt werd');
assert.ok(!D.hasWatchedKey('w:m:t:dune|2021') && D.hasWatchedKey('w:m:tmdb:438631'), 'titelsleutel ±1 weg, tmdb blijft staan');
assert.ok(!D.movieWatched(dune), 'nieuwste gebeurtenis (verwijdering titelsleutel) wint: ook uit op de server met tmdb');
D.setMovieWatched(dune, true);
assert.ok(D.movieWatched(dune) && D.movieWatched({ id: 'xv999', title: 'Dune', year: 2022 }), 'opnieuw gezien: nieuwste is weer een toevoeging');
D.setMovieWatched(dune, true);
D.setMovieWatched(dune, false);
let json = SM.toJSON({}, B.data._st());
const rem = json.removed.watched;
['xv1', 'w:m:tmdb:438631', 'w:m:imdb:tt1160419', 'w:m:t:dune|2021'].forEach((k) => assert.ok(rem[k], 'in removed: ' + k));
assert.strictEqual(new Set(['xv1', 'w:m:tmdb:438631', 'w:m:imdb:tt1160419', 'w:m:t:dune|2021'].map((k) => rem[k])).size, 1, 'zelfde tijd');
assert.ok(!json.watched.some((x) => /dune|438631|xv1$/.test(x.id)), 'niets meer gezien');
// aflevering + serie gezien
const got = { id: 'xs5', title: 'Game of Thrones', year: 2011, tmdb: 1399 };
const eps = [1, 2, 3].map((n) => ({ id: 'xe' + n, seriesID: 'xs5', season: 1, number: n }));
D.setEpisodesWatched(eps.slice(0, 2), true, got, { all: eps });
assert.ok(D.episodeWatched({ title: 'Game of Thrones', year: 2011 }, { id: 'other', season: 1, number: 2 }), 'aflevering op een andere server');
assert.ok(!D.seriesWatched(got), 'nog niet alle afleveringen');
D.setEpisodesWatched([eps[2]], true, got, { all: eps });
assert.ok(D.seriesWatched(got) && D.hasWatchedKey('w:s:tmdb:1399') && D.hasWatchedKey('w:s:t:gameofthrones|2011'), 'w:s: na alle afleveringen');
assert.strictEqual(D.contentEpisodeCount({ title: 'Game of Thrones', year: 2012 }), 3, 'telling via inhoudssleutels (jaar ±1)');
D.setEpisodesWatched([eps[1]], false, got, { all: eps });
assert.ok(!D.seriesWatched(got), 'w:s: weg als een aflevering niet meer gezien is');
assert.ok(!D.episodeWatched(got, eps[1]) && D.episodeWatched(got, eps[0]), 'alleen die aflevering uit');
// Trakt aired_episodes gaat voor het aantal op de server
D.setEpisodesWatched([eps[1]], true, got, { all: eps, aired: 5 });
assert.ok(!D.seriesWatched(got), 'aired 5 > 3 gezien');
// migratie: oude id-sleutels krijgen inhoudssleutels met dezelfde at; onbekend of tegenstrijdig blijft zoals het is
const st = B.data._st();
const t0 = Date.now() - 86400000;
st.sets.watched['xv50'] = { at: t0, on: true };
st.sets.watched['ep:xs60|2-3'] = { at: t0 + 1, on: true };
st.sets.watched['xv70'] = { at: t0 + 2, on: true };
st.sets.watched['xv80'] = { at: t0 + 3, on: true };
const catalog = {
  xv50: [{ type: 'movie', item: { id: 'xv50', title: 'Amélie', year: 2001, tmdb: 194 } }],
  xs60: [{ type: 'series', item: { id: 'xs60', title: 'Flikken Maastricht', year: null } }],
  xv80: [{ type: 'movie', item: { id: 'xv80', title: 'Heat', year: 1995 } }, { type: 'movie', item: { id: 'xv80', title: 'Up', year: 2009 } }]
};
const added = D.migrateWatchedKeys((id) => catalog[id] || []);
assert.strictEqual(added, 3, 'drie sleutels erbij');
assert.deepStrictEqual(st.sets.watched['w:m:tmdb:194'], { at: t0, on: true });
assert.deepStrictEqual(st.sets.watched['w:m:t:amelie|2001'], { at: t0, on: true });
assert.deepStrictEqual(st.sets.watched['w:e:t:flikkenmaastricht|0|2-3'], { at: t0 + 1, on: true });
assert.ok(!Object.keys(st.sets.watched).some((k) => /heat|up\|/.test(k)), 'tegenstrijdig: niets geraden');
assert.strictEqual(D.migrateWatchedKeys((id) => catalog[id] || []), 0, 'idempotent');
// grootte: boven 1 MB vallen eerst titelsleutels van films met een tmdb-sleutel weg, de oudste eerst
const big = { sets: { myList: {}, favorites: {}, watched: {}, recentChannels: {}, hiddenCategories: {} }, progress: {}, history: {} };
for (let i = 0; i < 6000; i++) { const at = Date.now() - i * 1000; big.sets.watched['w:m:tmdb:' + i] = { at, on: true }; big.sets.watched['w:m:t:titel' + i + '|2000'] = { at, on: true }; big.sets.watched['xv' + i] = { at, on: true }; }
const capped = SM.normalize(big);
const titles = Object.keys(capped.sets.watched).filter((k) => k.indexOf('w:m:t:') === 0);
assert.ok(titles.length < 6000 && titles.length > 4000, 'titelsleutels deels weg: ' + titles.length);
assert.ok(capped.sets.watched['w:m:t:titel0|2000'] && !capped.sets.watched['w:m:t:titel5999|2000'], 'de oudste eerst');
assert.strictEqual(Object.keys(capped.sets.watched).filter((k) => k.indexOf('w:m:tmdb:') === 0).length, 6000, 'tmdb-sleutels blijven');
assert.ok(JSON.stringify(SM.toJSON({}, capped)).length <= 1000000, 'hooguit 1 MB');
console.log('account: schrijven, lezen ±1, uitvinken, serie gezien, migratie, grootte ok');

// MARK: Trakt (connections.js): token, nooit null, wachtrij over een herstart, ids, zoektreffers, gezien als sleutels
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  B.app = { profile: { id: 'p1' } }; B.plan = { has: () => true };
  B.data.isMain = () => true;
  const calls = [];
  let http = () => ({ status: 200, json: {} });
  B.http = (url, o) => { calls.push({ url, o }); return Promise.resolve().then(() => http(url, o || {})); };
  const exp = (ms) => new Date(Date.now() + ms).toISOString();
  function setTokens(expMs) {
    const d = { trakt: { accessToken: 'A1', refreshToken: 'R1', expiresAt: exp(expMs), username: 'u' }, updatedAt: B.iso() };
    B.store.set('connections', { data: d, at: Date.parse(d.updatedAt) });
    server = { connections: { data: JSON.parse(JSON.stringify(d)), updatedAt: d.updatedAt } };
  }
  const refreshes = () => calls.filter((c) => /\/oauth\/token$/.test(c.url)).length;
  setTokens(2 * 3600000);
  load('player173.js');
  load('connections.js');
  let T = B.trakt;
  assert.ok(T.isLoggedIn(), 'ingelogd');
  // > 1 uur geldig: niet verversen
  await Promise.all([T._get('/sync/last_activities'), T._get('/sync/last_activities')]);
  assert.strictEqual(refreshes(), 0, 'niet verversen bij > 1 uur geldig');
  // < 1 uur: één verversing voor drie verzoeken tegelijk (single-flight)
  setTokens(30 * 60000); load('connections.js'); T = B.trakt; calls.length = 0;
  http = (url) => /\/oauth\/token$/.test(url) ? { status: 200, json: { access_token: 'A2', refresh_token: 'R2', expires_in: 7776000, created_at: Math.floor(Date.now() / 1000) } } : { status: 200, json: {} };
  await Promise.all([T._get('/a'), T._get('/b'), T._get('/c')]);
  assert.strictEqual(refreshes(), 1, 'één verversing tegelijk');
  assert.strictEqual(B.connections.trakt().accessToken, 'A2');
  // 401: één keer verversen en het verzoek opnieuw
  setTokens(5 * 86400000); load('connections.js'); T = B.trakt; calls.length = 0;
  let n401 = 0;
  http = (url, o) => {
    if (/\/oauth\/token$/.test(url)) return { status: 200, json: { access_token: 'A3', refresh_token: 'R3', expires_in: 7776000, created_at: Math.floor(Date.now() / 1000) } };
    if (o.headers.Authorization === 'Bearer A1') { n401++; return { status: 401, json: null }; }
    return { status: 200, json: { ok: 1 } };
  };
  const r401 = await T._get('/sync/last_activities');
  assert.deepStrictEqual(r401, { ok: 1 }); assert.strictEqual(refreshes(), 1, 'verversen na 401'); assert.strictEqual(n401, 1, 'één keer 401');
  // mislukte verversing: nooit trakt: null; een nieuwer token van een ander apparaat wordt overgenomen
  setTokens(10 * 60000); load('connections.js'); T = B.trakt; calls.length = 0; puts.length = 0;
  http = (url) => /\/oauth\/token$/.test(url) ? { status: 500, json: null } : { status: 200, json: {} };
  await T._get('/x');
  assert.ok(B.connections.trakt(), 'koppeling blijft na een mislukte verversing');
  assert.ok(!puts.some((p) => p.n === 'connections' && p.d.trakt === null), 'geen trakt: null naar het account');
  http = (url) => /\/oauth\/token$/.test(url) ? { status: 400, json: null } : { status: 200, json: {} };
  setTokens(10 * 60000); load('connections.js'); T = B.trakt; puts.length = 0;
  const other = { accessToken: 'B9', refreshToken: 'R9', expiresAt: exp(90 * 86400000), username: 'u' };
  const origSync = B.connections.sync;
  let syncs = 0;
  B.connections.sync = () => { syncs++; if (syncs >= 2) { const d = { trakt: other, updatedAt: B.iso(Date.now() + 5000) }; server.connections = { data: d, updatedAt: d.updatedAt }; } return origSync(); };
  await T._get('/x');
  assert.strictEqual(B.connections.trakt().accessToken, 'B9', 'nieuwer token uit het account overgenomen');
  assert.ok(!puts.some((p) => p.n === 'connections' && p.d.trakt === null), 'ook bij 400 geen null');
  B.connections.sync = origSync;

  // wachtrij: offline gezien markeren, herstart, daarna versturen met ids en watched_at
  setTokens(30 * 86400000); B.store.del('trakt.queue'); load('connections.js'); T = B.trakt; calls.length = 0;
  http = () => Promise.reject(new Error('offline'));
  T.queueWatched({ type: 'movie', id: 'xv1', title: 'Dune', year: 2021, tmdb: 438631, imdbID: 'tt1160419' }, true, Date.UTC(2026, 9, 1), false);
  T.queueWatched({ type: 'episode', id: 'e1', title: 'Game of Thrones', year: 2011, tmdb: 1399, season: 1, episode: 2 }, false, Date.UTC(2026, 9, 2), false);
  assert.ok(T.isMovieWatched({ title: 'Dune', year: 2021 }), 'meteen gezien in het geheugen');
  await T.queue.flush();
  assert.strictEqual(T.queue.list().length, 2, 'blijft in de wachtrij');
  assert.ok(T.queue.list().every((e) => e.tries === 1 && e.next > Date.now()), 'backoff');
  // herstart: nieuwe instantie leest de wachtrij uit de opslag
  load('connections.js'); T = B.trakt;
  assert.strictEqual(T.queue.list().length, 2, 'wachtrij overleeft een herstart');
  const sent = [];
  http = (url, o) => { sent.push({ url, body: o.body }); return { status: 201, json: { added: {}, not_found: { movies: [], shows: [], episodes: [] } } }; };
  B.store.set('trakt.queue', T.queue.list().map((e) => Object.assign(e, { next: 0 }))); T.queue.reload();
  await T.queue.flush();
  assert.strictEqual(T.queue.list().length, 0, 'verstuurd');
  const add = sent.find((s) => /\/sync\/history$/.test(s.url)), del = sent.find((s) => /\/sync\/history\/remove$/.test(s.url));
  assert.deepStrictEqual(add.body, { movies: [{ ids: { tmdb: 438631, imdb: 'tt1160419' }, watched_at: '2026-10-01T00:00:00.000Z' }] }, 'ids tmdb + imdb en watched_at');
  assert.deepStrictEqual(del.body, { shows: [{ ids: { tmdb: 1399 }, seasons: [{ number: 1, episodes: [{ number: 2 }] }] }] });
  // 429 met Retry-After; not_found = niet gelukt (diagnose)
  http = () => ({ status: 429, json: null, headers: { get: (h) => (h === 'Retry-After' ? '120' : null) } });
  T.queueWatched({ type: 'movie', id: 'xv2', title: 'Heat', year: 1995, tmdb: 949 }, true, Date.now(), false);
  await T.queue.flush();
  const e429 = T.queue.list()[0];
  assert.ok(e429.next - Date.now() > 110000 && e429.next - Date.now() <= 121000, 'Retry-After gevolgd');
  B.store.set('trakt.queue', T.queue.list().map((e) => Object.assign(e, { next: 0 }))); T.queue.reload();
  http = () => ({ status: 201, json: { added: { movies: 0 }, not_found: { movies: [{ ids: { tmdb: 949 } }] } } });
  await T.queue.flush();
  assert.strictEqual(T.queue.list().length, 0, 'not_found valt eruit');
  assert.ok(/Heat/.test(T.notFound[0].title), 'not_found in de diagnose');

  // zoeken: alleen een treffer met de juiste titel en het juiste jaar (±1)
  const res = [{ movie: { title: 'Dune', year: 1984, ids: { tmdb: 841 } } }, { movie: { title: 'Dune: Part Two', year: 2024, ids: { tmdb: 693134 } } }, { movie: { title: 'Dune', year: 2021, ids: { tmdb: 438631 } } }];
  assert.strictEqual(T._pickHit(res, 'Dune', 2022, false).ids.tmdb, 438631, 'titel + jaar ±1');
  assert.strictEqual(T._pickHit(res, 'Dune', 2010, false), null, 'jaar klopt niet');
  assert.strictEqual(T._pickHit(res, 'Dune', 0, false), null, 'zonder jaar en twee treffers: niets');
  assert.strictEqual(T._pickHit([res[1]], 'Dune', 2024, false), null, 'blind list[0] niet');
  // gezien van Trakt als inhoudssleutels, ook zonder IMDb-id; serie gezien met aired_episodes
  const c = T._buildCache([{ movie: { title: 'Vaiana', year: 2016, ids: { tmdb: 277834, imdb: null } } }],
    [{ show: { title: 'Flikken Maastricht', year: 2007, aired_episodes: 2, ids: { tmdb: 3, imdb: null } }, seasons: [{ number: 1, episodes: [{ number: 1 }, { number: 2 }] }] }]);
  assert.ok(c.keys.includes('w:m:tmdb:277834') && c.keys.includes('w:m:t:vaiana|2016'), 'film zonder IMDb');
  assert.ok(c.keys.includes('w:e:t:flikkenmaastricht|2007|1-2') && c.keys.includes('w:s:tmdb:3'), 'aflevering + serie gezien');
  console.log('Trakt: token (> 1 uur niet, < 1 uur en 401 wel, één tegelijk), nooit null, wachtrij + herstart, 429, not_found, zoeken, sleutels ok');

  // MARK: build 173: nooit een ouder Trakt-token uit het account; waarschuwing alleen bij een blijvende fout
  const D90 = 90 * 86400000;
  setTokens(D90); load('connections.js'); T = B.trakt; puts.length = 0;
  B.store.set('connections', { data: { trakt: { accessToken: 'A2', refreshToken: 'R2', expiresAt: exp(D90), username: 'u' }, updatedAt: B.iso() }, at: Date.now() });
  load('connections.js'); T = B.trakt; puts.length = 0;
  let later = B.iso(Date.now() + 60000);
  B.emit('state', { connections: { data: { trakt: { accessToken: 'A1', refreshToken: 'R1', expiresAt: exp(D90 - 86400000), username: 'u' },
    opensubtitles: { token: 'OS1', username: 'x' }, updatedAt: later }, updatedAt: later } });
  await wait(5);
  assert.strictEqual(B.connections.trakt().accessToken, 'A2', 'ouder token uit het account niet overgenomen');
  assert.strictEqual(B.connections.opensubtitles().token, 'OS1', 'de rest van het account wel');
  assert.ok(puts.some((p) => p.n === 'connections' && p.d.trakt.accessToken === 'A2'), 'eigen token terug naar het account');
  later = B.iso(Date.now() + 120000);
  B.emit('state', { connections: { data: { trakt: { accessToken: 'A5', refreshToken: 'R5', expiresAt: exp(D90 + 86400000), username: 'u' }, updatedAt: later }, updatedAt: later } });
  assert.strictEqual(B.connections.trakt().accessToken, 'A5', 'nieuwer token wel');
  // verlopen token en Trakt weigert het refresh-token (400/401): blijvend, waarschuwing "Opnieuw inloggen bij Trakt"
  setTokens(-60000); load('connections.js'); T = B.trakt;
  http = (url) => /\/oauth\/token$/.test(url) ? { status: 400, json: { error: 'invalid_grant' } } : { status: 401, json: null };
  await T.refresh(true);
  assert.ok(T.warning() && T.warning().reauth, 'opnieuw inloggen nodig');
  assert.strictEqual(T.warning().text, 'Link with Trakt again');
  // build 206: OAuth naar auth.trakt.tv; invalid_grant wordt niet bij api.trakt.tv herhaald (2 pogingen = 2 redirect-URI's)
  const oauthHosts = () => calls.filter((c) => /\/oauth\/token$/.test(c.url)).map((c) => c.url.replace(/\/oauth\/token$/, ''));
  calls.length = 0; B.store.del('trakt.health'); setTokens(-60000); load('connections.js'); T = B.trakt;
  http = (url) => /\/oauth\/token$/.test(url) ? { status: 400, json: { error: 'invalid_grant', error_description: 'session not found' } } : { status: 401, json: null };
  await T.refresh(true);
  assert.ok(oauthHosts().length >= 1 && oauthHosts().every((h) => h === 'https://auth.trakt.tv'), 'invalid_grant: alleen auth.trakt.tv');
  assert.ok(T.warning() && T.warning().reauth, 'invalid_grant: opnieuw koppelen');
  // 5xx of netwerkfout bij auth.trakt.tv: terugval op api.trakt.tv
  calls.length = 0; B.store.del('trakt.health'); setTokens(-60000); load('connections.js'); T = B.trakt;
  http = (url) => /auth\.trakt\.tv\/oauth\/token$/.test(url) ? { status: 503, json: null }
    : /oauth\/token$/.test(url) ? { status: 200, json: { access_token: 'A7', refresh_token: 'R7', expires_in: 7776000, created_at: Math.floor(Date.now() / 1000) } } : { status: 200, json: {} };
  await T._get('/x');
  assert.deepStrictEqual(oauthHosts().slice(0, 2), ['https://auth.trakt.tv', 'https://api.trakt.tv'], '5xx: terugval op api.trakt.tv');
  assert.strictEqual(B.connections.trakt().accessToken, 'A7', 'verversen via de terugval gelukt');
  calls.length = 0; setTokens(-60000); load('connections.js'); T = B.trakt;
  http = (url) => /auth\.trakt\.tv\//.test(url) ? Promise.reject(new Error('cors')) : /oauth\/token$/.test(url) ? { status: 200, json: { access_token: 'A8', refresh_token: 'R8', expires_in: 7776000, created_at: Math.floor(Date.now() / 1000) } } : { status: 200, json: {} };
  await T._get('/x');
  assert.strictEqual(B.connections.trakt().accessToken, 'A8', 'netwerkfout: terugval op api.trakt.tv');
  // een oude opgeslagen host (api.trakt.tv) wint niet meer
  B.store.set('trakt.oauthHost', 'https://api.trakt.tv'); calls.length = 0; setTokens(-60000); load('connections.js'); T = B.trakt;
  http = (url) => /oauth\/token$/.test(url) ? { status: 200, json: { access_token: 'A9', refresh_token: 'R9', expires_in: 7776000, created_at: Math.floor(Date.now() / 1000) } } : { status: 200, json: {} };
  await T._get('/x');
  assert.strictEqual(oauthHosts()[0], 'https://auth.trakt.tv', 'opgeslagen oude host wint niet');
  http = (url) => /oauth\/token$/.test(url) ? { status: 400, json: { error: 'invalid_grant' } } : { status: 401, json: null };
  setTokens(-60000); load('connections.js'); T = B.trakt; B.store.del('trakt.health');
  await T.refresh(true);
  assert.ok(B.connections.trakt(), 'koppeling blijft (opnieuw inloggen vervangt hem)');
  // build 206: lokaal gezien en hervatpunt blijven bestaan na invalid_grant, na uitloggen en zonder Trakt-token
  D.setMovieWatched(dune, true);
  D.setProgress('xv-resume', { id: 'xv-resume', fraction: 0.42 });
  const localOK = (msg) => {
    assert.ok(D.movieWatched(dune), 'lokaal gezien blijft: ' + msg);
    assert.ok(B.p173.watchedWith(D.movieWatched(dune), T.isLoggedIn(), false), 'S.movieWatched blijft waar: ' + msg);
    assert.strictEqual(D.progress('xv-resume').fraction, 0.42, 'hervatpunt blijft: ' + msg);
  };
  localOK('na invalid_grant');
  B.store.del('trakt.health'); setTokens(-60000); load('connections.js'); T = B.trakt; B.store.del('trakt.health');
  http = (url) => /oauth\/token$/.test(url) ? { status: 400, json: { error: 'invalid_grant', error_description: 'session not found' } } : { status: 401, json: null };
  await T.refresh(true); await T._get('/sync/last_activities').catch(() => {});
  localOK('na herhaald invalid_grant en 401');
  await T.logout();
  assert.ok(!B.connections.trakt(), 'uitgelogd bij Trakt');
  localOK('na uitloggen bij Trakt');
  assert.ok(!T.isLoggedIn()); await T.refresh(true); await T.queue.flush();
  localOK('zonder Trakt-token (sync en wachtrij doen niets)');
  setTokens(D90); load('connections.js'); T = B.trakt; B.store.del('trakt.health');
  // tijdelijke fouten (5xx, netwerk): geen waarschuwing, pas na 24 uur
  B.store.del('trakt.health'); setTokens(D90); load('connections.js'); T = B.trakt;
  http = () => ({ status: 503, json: null });
  await T.refresh(true);
  assert.strictEqual(T.warning(), null, 'tijdelijke fout: geen waarschuwing');
  http = () => Promise.reject(new Error('offline'));
  await T.refresh(true);
  assert.strictEqual(T.warning(), null, 'netwerkfout: geen waarschuwing');
  B.store.set('trakt.health', { kind: 'transient', since: Date.now() - 25 * 3600000 }); load('connections.js'); T = B.trakt;
  assert.strictEqual(T.warning().text, 'Trakt: could not connect', 'na 24 uur wel');
  http = () => ({ status: 423, json: null });
  await T.refresh(true);
  assert.strictEqual(T.warning().kind, 'locked', '423: account vergrendeld');
  // geslaagde sync: weg
  http = (url) => ({ status: 200, json: /last_activities/.test(url) ? { all: 'x' } : [] });
  await T.refresh(true);
  assert.strictEqual(T.warning(), null, 'na een geslaagde sync geen waarschuwing');
  // Nu synchroniseren: eerst de wachtrij, dan ophalen
  calls.length = 0;
  http = (url) => (/\/sync\/history/.test(url) ? { status: 201, json: { added: {} } } : { status: 200, json: /last_activities/.test(url) ? { all: 'y' } : [] });
  T.queueWatched({ type: 'movie', id: 'xv3', title: 'Heat', year: 1995, tmdb: 949 }, true, Date.now(), false);
  await T.syncNow();
  const order = calls.map((c) => c.url.replace(/^https:\/\/api\.trakt\.tv/, '').split('?')[0]);
  assert.ok(order.indexOf('/sync/history') >= 0 && order.indexOf('/sync/history') < order.indexOf('/sync/last_activities'), 'wachtrij vóór ophalen: ' + order.join(','));
  assert.strictEqual(T.queue.list().length, 0);
  console.log('Trakt 173: ouder token niet over een nieuwer, waarschuwing alleen bij 401/403/423 of > 24 uur, Nu synchroniseren ok');

  // MARK: build 173: OpenSubtitles blijft ingelogd
  const osCalls = [];
  const OS = { isLinked: () => B.opensubtitles.isLinked(), login: (u, p) => B.opensubtitles.login(u, p) };
  let osHttp = () => ({ status: 200, json: {} });
  B.proxyPost = (req) => { osCalls.push(JSON.parse(JSON.stringify(req))); return Promise.resolve().then(() => osHttp(req)); };
  const H = 3600000;
  function setOS(o, loggedAgo) {
    const d = { opensubtitles: o, updatedAt: B.iso() };
    B.store.set('connections', { data: d, at: Date.parse(d.updatedAt) });
    server = { connections: { data: JSON.parse(JSON.stringify(d)), updatedAt: d.updatedAt } };
    if (loggedAgo == null) B.store.del('os.loggedInAt'); else B.store.set('os.loggedInAt', Date.now() - loggedAgo);
    load('connections.js');
  }
  const okLogin = (tok) => (req) => req.path === '/login' ? { status: 200, json: { token: tok, base_url: 'vip-api.opensubtitles.com' } } : { status: 200, json: { data: [], tokenSeen: req.token } };
  // 1. token ouder dan 23 uur + wachtwoord: eerst stil opnieuw inloggen
  setOS({ token: 'T1', username: 'u', password: 'pw' }, 24 * H); osCalls.length = 0; osHttp = okLogin('T2');
  await B.opensubtitles._request('/infos/user', 'GET');
  assert.deepStrictEqual(osCalls.map((c) => c.path), ['/login', '/infos/user'], 'eerst /login');
  assert.strictEqual(osCalls[1].token, 'T2', 'nieuw token gebruikt');
  assert.strictEqual(B.connections.opensubtitles().password, 'pw', 'wachtwoord blijft bewaard');
  // 2. 401 met wachtwoord: stil opnieuw inloggen en opnieuw proberen
  setOS({ token: 'T1', username: 'u', password: 'pw' }, H); osCalls.length = 0;
  osHttp = (req) => req.path === '/login' ? { status: 200, json: { token: 'T3' } } : (req.token === 'T1' ? { status: 401, json: { message: 'expired' } } : { status: 200, json: { link: 'x' } });
  const j = await B.opensubtitles._request('/download', 'POST', null, { file_id: 1 });
  assert.strictEqual(j.link, 'x'); assert.strictEqual(B.connections.opensubtitles().token, 'T3');
  // 3. netwerk, 429, 5xx bij /login: blijft ingelogd
  for (const st of [429, 503, null]) {
    setOS({ token: 'T1', username: 'u', password: 'pw' }, H);
    osHttp = (req) => req.path === '/login' ? (st == null ? Promise.reject(new Error('net')) : { status: st, json: null }) : { status: 401, json: { message: 'x' } };
    await B.opensubtitles._request('/download', 'POST').catch(() => null);
    assert.ok(OS.isLinked(), "blijft ingelogd bij " + st);
  }
  // 4. 429/5xx bij een gewone aanroep: niets met de sessie
  setOS({ token: 'T1', username: 'u', password: 'pw' }, H); osCalls.length = 0;
  osHttp = () => ({ status: 503, json: null });
  await B.opensubtitles._request('/download', 'POST').catch(() => null);
  assert.ok(OS.isLinked() && !osCalls.some((c) => c.path === '/login'), '5xx: niet opnieuw inloggen, niet uitloggen');
  // 5. zonder wachtwoord en een 401: niet uitloggen, wel een melding
  setOS({ token: 'T1', username: 'u' }, H); osCalls.length = 0;
  osHttp = () => ({ status: 401, json: { message: 'x' } });
  const e5 = await B.opensubtitles._request('/download', 'POST').then(() => null, (e) => e);
  assert.ok(OS.isLinked(), 'zonder wachtwoord niet uitloggen');
  assert.strictEqual(e5.message, 'Your OpenSubtitles session has expired. Sign in again in Settings.');
  // 6. foute gegevens (400/401 van /login): uitloggen, ook in het account
  setOS({ token: 'T1', username: 'u', password: 'oud' }, H); puts.length = 0;
  osHttp = (req) => req.path === '/login' ? { status: 401, json: { message: 'bad' } } : { status: 401, json: { message: 'x' } };
  await B.opensubtitles._request('/download', 'POST').catch(() => null);
  assert.ok(!OS.isLinked(), 'foute gegevens: uitgelogd');
  assert.ok(puts.some((p) => p.n === 'connections' && p.d.opensubtitles === null));
  // 7. foute gegevens hier, maar op een ander apparaat al opnieuw ingelogd: dat overnemen, niet uitloggen
  setOS({ token: 'T1', username: 'u', password: 'oud' }, H);
  const fresh = { opensubtitles: { token: 'T9', username: 'u', password: 'nieuw' }, updatedAt: B.iso(Date.now() + 5000) };
  server = { connections: { data: fresh, updatedAt: fresh.updatedAt } };
  osHttp = (req) => req.path === '/login' ? { status: 401, json: { message: 'bad' } } : (req.token === 'T9' ? { status: 200, json: { ok: 1 } } : { status: 401, json: { message: 'x' } });
  const j7 = await B.opensubtitles._request('/download', 'POST');
  assert.deepStrictEqual(j7, { ok: 1 }); assert.strictEqual(B.connections.opensubtitles().token, 'T9');
  // 8. inloggen in de browser bewaart het wachtwoord
  setOS(null, null); osHttp = okLogin('T4');
  await OS.login('u', 'geheim');
  assert.strictEqual(B.connections.opensubtitles().password, 'geheim'); assert.ok(B.store.get('os.loggedInAt', 0) > 0);
  console.log('OpenSubtitles 173: stil opnieuw inloggen (23 uur, 401), niet uitloggen bij netwerk/429/5xx of zonder wachtwoord, alleen bij foute gegevens ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
