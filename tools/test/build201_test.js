'use strict';
// Build 201: de toegangscontrole faalt dicht (web/js/build201.js en web/js/plan.js): TTL gratis/proef 7 dagen en betaald 30 dagen,
// nooit voorbij existing_from / expires_at, stream_start zonder antwoord alleen op een geldig recht, geen recht en geen antwoord =
// Verbinding vereist. Draaien: node tools/test/build201_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '../../web/js');
const ls = new Map();
global.window = globalThis;
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k), key: (i) => [...ls.keys()][i], get length() { return ls.size; } };
globalThis.document = { readyState: 'complete', hidden: false, visibilityState: 'visible', documentElement: { getAttribute: () => null, dir: 'ltr' }, addEventListener: () => {}, createElement: () => ({}) };
globalThis.addEventListener = () => {};
globalThis.setInterval = () => 0;
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'nl-NL', onLine: true }, configurable: true });
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('core.js');
const B = globalThis.B;
B.L = (k) => k;
let signedIn = true, answer = null;
B.account = { isSignedIn: () => signedIn, userId: () => 'u1', authed: () => Promise.resolve(answer ? { ok: true, status: 200, json: answer } : { ok: false, status: 503 }) };
B.config = Object.assign(B.config || {}, { supabaseUrl: 'https://example.invalid', supabaseKey: 'test' });
load('build201.js');
load('plan.js');
const X = B.b201, P = B.plan;
const D = 86400000;
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const t0 = 1800000000000;

// pure logica
eq(X.FREE_TTL_MS, 7 * D); eq(X.PAID_TTL_MS, 30 * D);
eq(X.isPaid('free', null), false); eq(X.isPaid(null, null), false); eq(X.isPaid('lifetime', 'lifetime'), true);
eq(X.isPaid('lifetime', 'active'), true); eq(X.isPaid('lifetime', null), true); eq(X.isPaid('lifetime', 'trialing'), false);
eq(X.bound('free', null, null, null, t0 + 3 * D), t0 + 3 * D);
eq(X.bound('free', null, null, null, null), null);
eq(X.bound('free', 'expired', t0 + D, null, null), null);
eq(X.bound('lifetime', 'lifetime', t0 + D, null, null), null);
eq(X.bound('lifetime', 'active', t0 + 10 * D, null, null), t0 + 10 * D);
eq(X.bound('lifetime', 'active', null, null, null), null);
eq(X.bound('lifetime', 'trialing', t0 + 5 * D, t0 + 3 * D, null), t0 + 3 * D);
eq(X.validUntil(t0, false, null), t0 + 7 * D);
eq(X.validUntil(t0, true, null), t0 + 30 * D);
eq(X.validUntil(t0, true, t0 + 2 * D), t0 + 2 * D);
eq(X.validUntil(t0, false, t0 + 20 * D), t0 + 7 * D);
const g = X.validUntil(t0, false, null);
eq(X.cacheValid(t0, t0, g), true);
eq(X.cacheValid(t0 + 7 * D - 1, t0, g), true);
eq(X.cacheValid(t0 + 7 * D, t0, g), false);
eq(X.cacheValid(t0 + 8 * D, t0, X.validUntil(t0, true, null)), true);
eq(X.cacheValid(t0 + 31 * D, t0, X.validUntil(t0, true, null)), false);
eq(X.cacheValid(t0 + 3 * D, t0, X.validUntil(t0, false, t0 + 2 * D)), false, 'gratis na existing_from');
eq(X.cacheValid(t0 + 11 * D, t0, X.validUntil(t0, true, t0 + 10 * D)), false, 'abonnement na expires_at');
eq(X.cacheValid(t0, null, null), false, 'nooit een antwoord');
eq(X.cacheValid(t0, t0, null), false);
eq(X.cacheValid(t0 - 2 * D, t0, g), false, 'klok teruggezet');
eq(X.cacheValid(t0 - 60000, t0, g), true, 'kleine afwijking');
eq(X.connectRequired(true, true, true, true), false);
eq(X.connectRequired(true, true, false, true), true);
eq(X.connectRequired(true, true, false, false), false, 'ophalen loopt nog');
eq(X.connectRequired(false, true, false, true), false);
eq(X.connectRequired(true, false, false, true), false, 'zonder configuratie');
eq(X.streamFailureAllowed(true, true, true), true);
eq(X.streamFailureAllowed(true, true, false), false);
eq(X.streamFailureAllowed(true, false, false), true);
eq(X.streamFailureAllowed(false, true, false), true);

// plan.js met een bewaard recht
function ent(plan, extra) {
  return Object.assign({ plan, limits: plan === 'free' ? { streams: 1, devices: 2, servers: 1 } : { streams: 3, devices: 15, servers: null },
    features: {}, upgrade: { url: 'https://bingr.online/upgrade/', link: true } }, extra || {});
}
function store(raw, at) {
  ls.clear();
  const norm = P.normalize(raw); norm.at = at;
  ls.set('bingr.web.plan.u1', JSON.stringify(norm));
  P.load.call(null);
}
// de opslag van de speler zit in B.store; zet het recht via apply en stel de tijd daarna in
function seed(raw, at) {
  ls.clear();
  signedIn = true;
  B.emit('wipe');
  P.apply(raw);
  const s = B.store.get('plan.u1', null);
  s.at = at; B.store.set('plan.u1', s);
  B.emit('wipe'); // cache in het geheugen leeg
  B.store.set('plan.u1', s);
  P.load();
}
const now = Date.now();
// nooit een antwoord, ingelogd: niet toegestaan zodra het ophalen geen antwoord kreeg
B.emit('wipe'); ls.clear(); P.load();
eq(P.cacheValid(), false, 'geen cache');
eq(P.connectRequired(), false, 'ophalen loopt nog');
eq(P.streamFailureAllowed(), false, 'stream_start zonder antwoord en zonder cache');
P.noteNoAnswer();
eq(P.connectRequired(), true, 'geen cache en geen antwoord');
// niet ingelogd: niets verandert
signedIn = false;
eq(P.connectRequired(), false); eq(P.streamFailureAllowed(), true);
signedIn = true;

// gratis recht, 6 dagen oud: gewoon kijken; 8 dagen oud: Verbinding vereist
seed(ent('free'), now - 6 * D);
eq(P.cacheValid(), true, 'gratis 6 dagen');
eq(P.streamFailureAllowed(), true, 'stream_start faalt binnen de TTL');
eq(P.connectRequired(), false);
seed(ent('free'), now - 8 * D);
eq(P.cacheValid(), false, 'gratis 8 dagen');
eq(P.streamFailureAllowed(), false, 'stream_start faalt na de TTL');
P.noteNoAnswer();
eq(P.connectRequired(), true, 'gratis 8 dagen zonder antwoord');
// betaald (Lifetime): 20 dagen oud nog geldig, 31 dagen niet
seed(ent('lifetime'), now - 20 * D);
eq(P.cacheValid(), true, 'Lifetime 20 dagen');
seed(ent('lifetime'), now - 31 * D);
eq(P.cacheValid(), false, 'Lifetime 31 dagen');
// gratis met bekende existing_from over 2 dagen (cache van 1 dag oud): na existing_from niet meer geldig
seed(ent('free', { premium: { enabled: true, active: false, existing_from: new Date(now + 2 * D).toISOString() } }), now - D);
eq(P.cacheValid(now), true, 'vóór existing_from');
eq(P.cacheValid(now + 3 * D), false, 'na existing_from, ook binnen 7 dagen');
// abonnement dat over 5 dagen afloopt
B.premium = B.premium || { normalize: (r) => (r ? { enabled: !!r.enabled, active: !!r.active, status: r.status || null, expires_at: r.expires_at || null, trial_until: r.trial_until || null } : null), isSubscription: () => false };
seed(ent('lifetime', { premium: { enabled: true, active: true, source: 'stripe', status: 'active', plan: 'year', expires_at: new Date(now + 5 * D).toISOString() } }), now - D);
eq(P.cacheValid(now + 4 * D), true, 'abonnement vóór expires_at');
eq(P.cacheValid(now + 6 * D), false, 'abonnement na expires_at');
// markLocked ververst het tijdstip van het antwoord niet
seed(ent('free'), now - 8 * D);
const at0 = P.get().at;
P.markLocked('stats');
eq(P.get().at, at0, 'markLocked verlengt de geldigheid niet');
eq(P.cacheValid(), false);

// recht van vóór build 201 zonder tijdstip: telt vanaf nu, eenmalig bewaard
ls.clear(); B.emit('wipe');
const legacy = P.normalize(ent('free')); delete legacy.at;
B.store.set('plan.u1', legacy);
P.load();
eq(P.cacheValid(), true, 'oud recht zonder tijdstip');
eq(typeof B.store.get('plan.u1', null).at, 'number', 'tijdstip bewaard');

// vers antwoord herstelt alles
(async () => {
  seed(ent('free'), now - 9 * D);
  P.noteNoAnswer();
  eq(P.connectRequired(), true);
  answer = ent('lifetime');
  eq(await P.fetch(), true);
  eq(P.cacheValid(), true, 'vers antwoord');
  eq(P.connectRequired(), false, 'scherm weg na antwoord');
  answer = null;
  seed(ent('free'), now - 9 * D);
  eq(await P.fetch(), false);
  eq(P.connectRequired(), true, 'ophalen zonder antwoord met verlopen recht');
  // de vorm van de pagina's: vertalingen en scripts
  const html = fs.readFileSync(path.join(__dirname, '../../web/index.html'), 'utf8');
  assert.ok(html.indexOf('build201.js') > 0 && html.indexOf('build201.js') < html.indexOf('js/plan.js'), 'build201.js vóór plan.js'); n++;
  console.log('build201: ' + n + ' controles geslaagd');
})().catch((e) => { console.error(e); process.exit(1); });
