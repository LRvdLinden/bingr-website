// Trakt-audit: een serie met afwijkend aanbiedersjaar vinden, scrobble-stop onder de 80% zolang Bingr het nog niet als
// gezien telt, en een melding als Trakt niet meedoet. Draaien: node tools/test/trakt_audit_test.js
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
const B = globalThis.B;
B.L = (k) => k;
const puts = [];
let server = {};
B.account = { isSignedIn: () => true, userId: () => 'u1', getState: () => Promise.resolve(JSON.parse(JSON.stringify(server))),
  putState: (n, d) => { puts.push({ n, d }); return Promise.resolve(B.iso()); }, readProfiles: () => Promise.resolve([]), serverKey: () => 'cid' };
let main = true, planOK = true, scrobbleOn = true;
B.app = { profile: { id: 'p1' } };
B.plan = { has: () => planOK };
B.data = { isMain: () => main, profiles: [{ id: 'p1' }, { id: 'p2' }], shared: (k, d) => (k === 'traktScrobble' ? scrobbleOn : d) };
load('player173.js');
const P = B.p173;

(async () => {
  // MARK: pure regel (player173.js)
  assert.strictEqual(P.traktSkipReason(false, false, false, false), null, 'geen koppeling: niets te melden');
  assert.strictEqual(P.traktSkipReason(true, true, true, true), null, 'alles in orde');
  assert.strictEqual(P.traktSkipReason(true, false, true, true), 'profile');
  assert.strictEqual(P.traktSkipReason(true, false, false, false), 'profile', 'profiel gaat voor');
  assert.strictEqual(P.traktSkipReason(true, true, false, true), 'plan');
  assert.strictEqual(P.traktSkipReason(true, true, true, false), 'off');

  const exp = (ms) => new Date(Date.now() + ms).toISOString();
  const d = { trakt: { accessToken: 'A1', refreshToken: 'R1', expiresAt: exp(30 * 86400000), username: 'u' }, updatedAt: B.iso() };
  B.store.set('connections', { data: d, at: Date.parse(d.updatedAt) });
  server = { connections: { data: JSON.parse(JSON.stringify(d)), updatedAt: d.updatedAt } };
  const calls = [];
  let http = () => ({ status: 200, json: {} });
  B.http = (url, o) => { calls.push({ url, o }); return Promise.resolve().then(() => http(url, o || {})); };
  load('connections.js');
  const T = B.trakt;
  assert.ok(T.isLoggedIn());

  // MARK: serie met afwijkend jaar: Black Doves (2024), aanbieder zet 2026
  const hit = { show: { title: 'Black Doves', year: 2024, ids: { tmdb: 223365, imdb: 'tt24053704', trakt: 1 } } };
  const other = { show: { title: 'Black Doves Rising', year: 2020, ids: { tmdb: 5 } } };
  assert.strictEqual(T._pickHit([hit, other], 'Black Doves', 2026, true).ids.tmdb, 223365, 'serie: één treffer met dezelfde titel telt');
  assert.strictEqual(T._pickHit([hit], 'Black Doves', 2024, true).ids.tmdb, 223365, 'jaar klopt');
  assert.strictEqual(T._pickHit([{ movie: { title: 'Black Doves', year: 2024, ids: { tmdb: 9 } } }], 'Black Doves', 2026, false), null, 'film: blijft strikt');
  assert.strictEqual(T._pickHit([{ show: { title: 'The Office', year: 2001, ids: { tmdb: 1 } } }, { show: { title: 'The Office', year: 2005, ids: { tmdb: 2 } } }], 'The Office', 2023, true), null, 'twee treffers met dezelfde titel: niets');
  assert.strictEqual(T._pickHit([{ show: { title: 'Dallas', year: 2012, ids: { tmdb: 3 } } }], 'Dallas', 1984, true), null, 'aanbiedersjaar vóór de serie: een latere serie is een andere serie');

  // resolveIds: eerste zoekopdracht met jaarfilter vindt niets, de tweede zonder
  http = (url) => {
    if (/\/search\/show/.test(url)) return { status: 200, json: /years=/.test(url) ? [] : [hit] };
    return { status: 200, json: {} };
  };
  calls.length = 0;
  const ids = await T._resolveIds({ type: 'episode', title: 'Black Doves', year: 2026, season: 2, episode: 5 }, true);
  assert.strictEqual(ids && ids.tmdb, 223365, 'serie gevonden zonder jaarfilter');
  const searches = calls.filter((c) => /\/search\/show/.test(c.url));
  assert.strictEqual(searches.length, 2, 'twee zoekopdrachten');
  assert.ok(/years=/.test(searches[0].url) && !/years=/.test(searches[1].url), 'eerst met, dan zonder jaarfilter');
  // een film zoekt maar één keer
  http = (url) => ({ status: 200, json: /\/search\/movie/.test(url) ? [] : {} });
  calls.length = 0;
  assert.strictEqual(await T._resolveIds({ type: 'movie', title: 'Zonder Treffer', year: 2020 }, false), null);
  assert.strictEqual(calls.filter((c) => /\/search\/movie/.test(c.url)).length, 1, 'film: één zoekopdracht');

  // MARK: scrobble-stop: onder de 80% zolang Bingr het niet als gezien telt
  const ep = { type: 'episode', id: 'e5', title: 'Black Doves', year: 2024, tmdb: 223365, season: 2, episode: 5 };
  const bodies = [];
  http = (url, o) => { if (/\/scrobble\//.test(url)) bodies.push({ url, body: o.body }); return { status: 201, json: { action: /stop/.test(url) && o.body.progress >= 80 ? 'scrobble' : 'pause' } }; };
  await T.scrobble('stop', ep, 0.82);
  assert.strictEqual(bodies[0].body.progress, 79.9, 'stop op 82% zonder vastgehouden gezien: 79,9');
  assert.deepStrictEqual(bodies[0].body.episode, { season: 2, number: 5 });
  assert.deepStrictEqual(bodies[0].body.show, { ids: { tmdb: 223365 } }, 'aflevering met ids van de serie');
  T.queueWatched(ep, true, Date.now(), true);
  await T.scrobble('stop', ep, 0.97);
  assert.strictEqual(bodies[1].body.progress, 97, 'met vastgehouden gezien: de echte positie');
  assert.strictEqual(T.queue.list().filter((e) => e.hold).length, 0, 'vastgehouden gezien vervalt als Trakt het telt');
  await T.scrobble('start', ep, 0.3);
  assert.strictEqual(bodies[2].body.progress, 30, 'start ongewijzigd');
  // build 206: een stop onder 1% geeft 422: bewust overgeslagen, geen fout en geen waarschuwing
  http = (url) => (/\/scrobble\//.test(url) ? { status: 422, json: null } : { status: 200, json: {} });
  assert.strictEqual(await T.scrobble('stop', ep, 0.004), 'skipped', 'stop <1%: 422 overgeslagen');
  assert.strictEqual(T.warning(), null, 'geen waarschuwing');
  assert.strictEqual(await T.scrobble('stop', ep, 0.5), 'failed', 'stop op 50% met 422 blijft een fout');
  // een aflevering zonder nummers gaat nooit als film
  bodies.length = 0;
  bodies.length = 0;
  assert.strictEqual(await T.scrobble('start', { type: 'episode', id: 'x', title: 'Black Doves', tmdb: 223365 }, 0.1), 'skipped');
  assert.strictEqual(bodies.length, 0, 'niets verstuurd');
  assert.strictEqual(T.queueWatched({ type: 'episode', id: 'x', title: 'Black Doves', tmdb: 223365 }, true, Date.now(), true), null, 'ook niet in de wachtrij');

  // MARK: melding als Trakt niet meedoet (één keer per reden)
  assert.strictEqual(T.startNotice('ok'), null);
  assert.strictEqual(T.startNotice('notfound'), 'Trakt: title not found, not synced');
  assert.strictEqual(T.startNotice('failed'), 'Trakt: could not connect');
  assert.strictEqual(T.startNotice('skipped'), null, 'alles in orde: niets te melden');
  main = false;
  assert.strictEqual(await T.scrobble('start', ep, 0.1), 'skipped', 'ander profiel: niet gescrobbled');
  assert.strictEqual(T.skipReason(), 'profile');
  assert.strictEqual(T.startNotice('skipped'), 'Trakt: not synced (only the main profile syncs)');
  assert.strictEqual(T.startNotice('skipped'), null, 'één keer per reden');
  main = true; planOK = false;
  assert.strictEqual(T.skipReason(), 'plan');
  assert.strictEqual(T.startNotice('skipped'), 'Trakt: not synced (needs Bingr Lifetime)');
  planOK = true; scrobbleOn = false;
  assert.strictEqual(T.skipReason(), 'off');
  assert.strictEqual(T.startNotice('skipped'), 'Trakt: not synced (turned off in Settings)');
  scrobbleOn = true;
  assert.strictEqual(T.skipReason(), null);

  // MARK: build 206: beoordelingen van Trakt: publiek (geen token), cache, 404/429/fout = niets tonen, lokale status onaangetast
  const rcalls = () => calls.filter((c) => /\/ratings/.test(c.url));
  const payload = { rating: 8.4, votes: 1000, distribution: { 1: 1, 10: 9 }, ratings: { imdb: { rating: 8.2 } } };
  calls.length = 0;
  http = (url) => (/\/ratings/.test(url) ? { status: 200, json: payload } : { status: 200, json: {} });
  let rr = await T.ratings('/movies/tt1/ratings');
  assert.strictEqual(rr.trakt.text, '8.4'); assert.strictEqual(rr.others[0].text, '8.2');
  assert.ok(/extended=all/.test(rcalls()[0].url), 'extended=all');
  assert.ok(!rcalls()[0].o.headers.Authorization, 'publiek: geen token');
  assert.strictEqual(rcalls()[0].o.headers['trakt-api-key'], 'cid');
  await T.ratings('/movies/tt1/ratings');
  assert.strictEqual(rcalls().length, 1, 'tweede keer uit de cache (12 uur)');
  // zonder Trakt-account of Lifetime en in een ander profiel werkt het ook (Trakt is alleen verrijking)
  main = false; planOK = false; calls.length = 0;
  assert.ok(!T.isLoggedIn(), 'Trakt doet hier niet mee');
  assert.strictEqual((await T.ratings('/shows/tt2/ratings')).trakt.text, '8.4', 'beoordelingen ook zonder Trakt');
  main = true; planOK = true;
  // 404: niets, en een uur niet opnieuw
  calls.length = 0; http = () => ({ status: 404, json: null });
  assert.strictEqual(await T.ratings('/movies/tt404/ratings'), null); await T.ratings('/movies/tt404/ratings');
  assert.strictEqual(rcalls().length, 1, '404 wordt even onthouden');
  // fout, netwerkfout en rommel: null, nooit een uitzondering
  calls.length = 0; http = () => ({ status: 500, json: null });
  assert.strictEqual(await T.ratings('/movies/tt500/ratings'), null);
  http = () => Promise.reject(new Error('offline'));
  assert.strictEqual(await T.ratings('/movies/tt501/ratings'), null);
  http = () => ({ status: 200, json: { rating: 0, votes: 0 } });
  assert.strictEqual(await T.ratings('/movies/tt502/ratings'), null, 'geen gegevens: blok verborgen');
  assert.strictEqual(await T.ratings(null), null);
  // 429 met Retry-After: daarna niets meer sturen tot dat voorbij is, en geen fout
  calls.length = 0; http = () => ({ status: 429, json: null, headers: { get: (k) => (k === 'Retry-After' ? '120' : null) } });
  assert.strictEqual(await T.ratings('/movies/tt429/ratings'), null);
  http = () => ({ status: 200, json: payload });
  assert.strictEqual(await T.ratings('/movies/tt430/ratings'), null, 'tijdens de wachttijd geen aanvraag');
  assert.strictEqual(rcalls().length, 1, 'na 429 geen tweede aanvraag');
  assert.strictEqual(T.warning(), null, 'een mislukte ratings-aanroep geeft geen Trakt-waarschuwing');
  assert.strictEqual(T.isLoggedIn() && !!B.connections.trakt(), true, 'koppeling blijft staan');

  console.log('Trakt-audit web: serie met afwijkend jaar, stop onder 80%, aflevering zonder nummers, meldingen ok');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
