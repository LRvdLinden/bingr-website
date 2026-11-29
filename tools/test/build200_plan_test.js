'use strict';
// Build 200: een account zonder plan komt alleen bij de plankeuze (BingrPremium.gate in assets/js/premium.js), en de
// accountpagina toont voor oude accounts, abonnementen en Lifetime de juiste teksten. Draaien: node tools/test/build200_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = globalThis;
(0, eval)(fs.readFileSync(path.join(__dirname, '../../assets/js/premium.js'), 'utf8'));
const G = globalThis.BingrPremium.gate;
let n = 0;
const eq = (a, b, m) => { assert.strictEqual(a, b, m); n++; };
const ent = (access, premium) => ({ access, premium });

// geen plan: nieuw account, Premium aan, plan nodig
eq(G(ent('activate', { enabled: true, active: false, source: null, status: null, required: true, trial_eligible: true })), 'plan', 'nieuw account zonder plan');
eq(G(ent('activate', { enabled: true, active: false, source: 'stripe', status: 'expired' })), 'plan', 'verlopen abonnement');
eq(G(ent('activate', { enabled: true, active: false, source: 'apple', status: 'revoked' })), 'plan', 'ingetrokken Apple-abonnement');
eq(G(ent('activate', null)), 'plan', 'Lifetime-only fase zonder premium-veld');
eq(G(ent('activate', { enabled: false })), 'plan', 'Premium uit maar plan nodig (build 167)');
// wel een plan: door naar Mijn Bingr
eq(G(ent('full', { enabled: true, active: true, source: 'stripe', status: 'active', plan: 'year' })), 'account', 'abonnement Stripe');
eq(G(ent('full', { enabled: true, active: true, source: 'stripe', status: 'trialing', plan: 'month' })), 'account', 'proef');
eq(G(ent('full', { enabled: true, active: true, source: 'apple', status: 'active', plan: 'year' })), 'account', 'abonnement via Apple');
eq(G(ent('full', { enabled: true, active: true, source: 'apple', status: 'trialing', plan: 'month' })), 'account', 'Apple-proef');
eq(G(ent('full', { enabled: true, active: true, source: 'lifetime', status: 'lifetime', plan: 'lifetime' })), 'account', 'Lifetime (ook via Apple)');
eq(G(ent('full', { enabled: true, active: true, source: 'stripe', status: 'past_due', plan: 'year' })), 'account', 'betaling mislukt maar nog actief');
eq(G(ent('activate', { enabled: true, active: true, source: 'apple', status: 'grace' })), 'account', 'actief wint van access');
// oud gratis account (tot existing_from): access full, niet actief
eq(G(ent('full', { enabled: true, active: false, source: null, status: null, required: false })), 'account', 'oud gratis account');
eq(G(ent('full', null)), 'account', 'zonder premium-veld');
// geen antwoord van de server: doorgaan, de server weigert zelf
eq(G(null), 'account');
eq(G(undefined), 'account');
eq(G({}), 'account');

// accountpagina: geen "Gratis" en geen vergrendelde Lifetime-blokken voor accounts zonder plan; de pagina stuurt door
const html = fs.readFileSync(path.join(__dirname, '../../account/index.html'), 'utf8');
assert.ok(/BingrPremium\.checkPlan[\s\S]{0,200}chk\.gate === "plan"[\s\S]{0,80}\.\.\/upgrade\//.test(html), 'account stuurt door naar de plankeuze'); n++;
assert.ok(html.indexOf('checkPlan') < html.indexOf('loadProfiles(), loadDevices()'), 'eerst controleren, dan laden'); n++;
const koppel = fs.readFileSync(path.join(__dirname, '../../koppelen/index.html'), 'utf8');
assert.ok(/chk\.gate === "plan"[\s\S]{0,80}upgrade/.test(koppel), 'koppelen stuurt door'); n++;
// elke tekst in beide talen
const keys = ['noPlan', 'freeUntil', 'planFree', 'premMissing', 'premIncluded', 'noPlanText', 'choosePlan', 'viewPlans', 'managePlan', 'trialUntil', 'pastDue', 'renews', 'ends',
  'lockedStatsP', 'lockedWatchingP', 'lockedHistoryP', 'lockedTextP', 'upgradeCtaP'];
keys.forEach((k) => { assert.strictEqual((html.match(new RegExp('\\b' + k + ':"', 'g')) || []).length, 2, k + ' in NL en EN'); n++; });
const up = fs.readFileSync(path.join(__dirname, '../../upgrade/index.html'), 'utf8');
['needPlan', 'needTrial', 'signOutBtn'].forEach((k) => { assert.strictEqual((up.match(new RegExp('\\b' + k + ': "', 'g')) || []).length, 2, k); n++; });
// geen vaste prijzen in de nieuwe teksten
assert.ok(!/premMissing:"[^"]*€/.test(html) && !/needPlan: "[^"]*€/.test(up)); n++;
console.log('build200: ' + n + ' controles geslaagd');
