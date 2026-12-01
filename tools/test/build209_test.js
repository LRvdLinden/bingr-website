'use strict';
// Build 209: welkomscherm "Kies je plan" op de webspeler (web/js/lifetime.js, LT.offerView): titel, tekst en knop zonder prijs
// en zonder Lifetime in alle talen; de knop opent bingr.online/upgrade/ (gastaankoop). Draaien: node tools/test/build209_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '../../web/js');
global.window = globalThis;
const ls = new Map();
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k), key: (i) => [...ls.keys()][i], get length() { return ls.size; } };
globalThis.document = { readyState: 'complete', hidden: false, documentElement: { getAttribute: () => null }, addEventListener: () => {}, createElement: () => ({}) };
globalThis.addEventListener = () => {};
globalThis.setInterval = () => 0;
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'nl-NL', onLine: true }, configurable: true });
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('core.js');
const B = globalThis.B;
B.account = { isSignedIn: () => false, userId: () => null, authed: () => Promise.resolve({ ok: false, status: 0 }) };
load('plan.js'); load('lifetime.js');
globalThis.BINGR_STRINGS = {};
fs.readdirSync(WEB).filter((f) => /^strings.*\.js$/.test(f)).sort((a, b) => (a === 'strings.js' ? -1 : b === 'strings.js' ? 1 : a < b ? -1 : 1)).forEach((f) => load(f));
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
B.lang = 'en';
let v = B.lifetime.offerView();
eq(v.title, 'Choose your plan'); eq(v.button, 'Choose a plan');
eq(v.text, 'Choose a plan, then create your Bingr account. Already have an account? Sign in.');
eq(v.url, 'https://bingr.online/upgrade/?guest=1', 'webspeler: opent bingr.online/upgrade/');
B.lang = 'nl';
v = B.lifetime.offerView();
eq(v.title, 'Kies je plan'); eq(v.button, 'Kies een plan');
eq(v.text, 'Kies een plan en maak daarna je Bingr-account. Heb je al een account? Log in.');
for (const lg of ['nl', 'en', 'de', 'fr', 'es', 'it', 'pt', 'tr', 'pl', 'ar', 'zh-Hans']) {
  B.lang = lg;
  v = B.lifetime.offerView();
  for (const s of [v.title, v.text, v.button]) { assert.ok(s && !/lifetime/i.test(s) && !/[€$]/.test(s), lg + ': ' + s); n++; }
  if (lg !== 'en') { assert.notStrictEqual(v.button, 'Choose a plan', lg); assert.notStrictEqual(v.text, 'Choose a plan, then create your Bingr account. Already have an account? Sign in.', lg); n++; }
}
// geen oude teksten meer op dit scherm
const src = fs.readFileSync(path.join(WEB, 'lifetime.js'), 'utf8');
const offer = src.slice(src.indexOf('LT.offerView'), src.indexOf('// MARK: aankondiging'));
assert.ok(!/Buy Lifetime|Start with Lifetime|Lifetime only/.test(offer)); n++;
console.log('build209_test: ' + n + ' controles OK');
