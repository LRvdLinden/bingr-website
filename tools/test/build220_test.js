// Build 220: een item uit Mijn lijst/favorieten/Verder kijken van een verwijderde server wordt op de andere servers gevonden,
// ook als de oude server een providerlabel voor de titel zette ("QZX - UNABOMBER" = "UNABOMBER"). Eerst exact, dan zonder label;
// alleen bij één kandidaat (of één met jaar ±1), nooit bij een ander TMDB-id of jaar.
// Draaien: node tools/test/build220_test.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '../../web/js');
global.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, key: () => null, length: 0 };
globalThis.document = { readyState: 'complete', hidden: false, documentElement: { getAttribute: () => null, dir: 'ltr' }, addEventListener: () => {}, createElement: () => ({}) };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'nl-NL', onLine: true }, configurable: true });
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('core.js');
const B = globalThis.B;
B.lang = 'nl';
const D = B.data = { customization: () => ({}), ageLimit: () => null, strict: () => false, shared: (k, d) => d, profilePref: () => null, lockedGroups: () => [],
  hiddenCategoryNames: () => ({}), secret: () => '', sources: [], history: () => [], progressList: () => [], setList: () => [], progress: () => null,
  isWatched: () => false, isMain: () => true, key: (s, i) => s + '|' + i };
B.media = { isMediaServer: () => false };
B.on = () => () => {};
B.ui = { h: () => ({}), router: { link: (p) => '#/' + p.join('/') } };
load('language.js'); load('build178.js'); load('providers.js'); load('library.js');
const Lib = B.lib;
// xs.js zonder DOM-deel (alleen de pure logica)
B.data = null; load('xs.js'); B.data = D;
const X = B.xs;

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m + ' (kreeg ' + JSON.stringify(a) + ')'); n++; };

// MARK: providerlabel eraf
eq(X.stripLabel('QZX - UNABOMBER'), 'UNABOMBER', 'QZX - titel');
eq(X.stripLabel('QZX: Titel'), 'Titel', 'QZX: titel');
eq(X.stripLabel('PRM | Titel'), 'Titel', 'PRM | titel');
eq(X.stripLabel('QZX|Titel'), 'Titel', 'NF|titel');
eq(X.stripLabel('24 - Hour'), '24 - Hour', 'alleen cijfers blijft heel');
eq(X.stripLabel('X-Men'), 'X-Men', 'streepje zonder spaties blijft heel');
eq(X.stripLabel('Spider-Man'), 'Spider-Man', 'Spider-Man blijft heel');
eq(X.stripLabel('QZX - '), 'QZX - ', 'zonder titel erna blijft heel');
eq(X.stripLabel('ABCDEF - Titel'), 'ABCDEF - Titel', 'label langer dan 4 blijft heel');
eq(X.stripLabel(''), '', 'leeg');
// NF is al een bekende aanduiding (Norfolk Island): de gewone titelopschoning haalt dat label er al af
eq(X.normTitle('NF - UNABOMBER'), 'unabomber', 'NF wordt al door de gewone opschoning verwijderd');
eq(X.stripLabel(null), '', 'null');
eq(X.looseNorm('QZX - UNABOMBER'), 'unabomber', 'looseNorm');
ok(X.normTitle('QZX - UNABOMBER') !== 'unabomber', 'exact verandert niet: het label blijft in de gewone sleutel');

// MARK: index en matchen
const mv = (id, t, extra) => Object.assign({ id, title: t, group: 'EN | Netflix' }, extra || {});
const idxOf = (series, movies) => X.buildIndex({ series: series || [], movies: movies || [], channels: [] });

let idx = idxOf([mv('a', 'UNABOMBER', { year: 2026 })]);
let meta = { t: 'QZX - UNABOMBER', k: 'series', y: null };
eq(X.matchTitle(meta, idx, 'series'), null, 'exact vindt hem niet');
eq(X.matchTitle(meta, idx, 'series', true).id, 'a', 'zonder label wel');
eq(X.matchTitle({ t: 'QZX - UNABOMBER', k: 'series', y: 2026 }, idx, 'series', true).id, 'a', 'met jaar');
eq(X.matchTitle({ t: 'QZX - UNABOMBER', k: 'series', y: 2010 }, idx, 'series', true), null, 'ander jaar: geen match');
eq(X.matchTitle({ t: 'QZX - UNABOMBER', k: 'series', tmdb: 5, y: null }, idxOf([mv('a', 'UNABOMBER', { tmdb: 9 })]), 'series', true), null, 'ander TMDB-id: geen match');
eq(X.matchTitle(meta, idx, 'movie', true), null, 'andere soort: geen match');

// kandidaat met label, titel zonder
idx = idxOf([], [mv('m1', 'QZX - Dune')]);
eq(X.matchTitle({ t: 'Dune', k: 'movie' }, idx, 'movie'), null, 'exact: kandidaat met label niet');
eq(X.matchTitle({ t: 'Dune', k: 'movie' }, idx, 'movie', true).id, 'm1', 'kandidaat met label wel in tweede poging');
// beide met een (ander) label
idx = idxOf([], [mv('m2', 'PRM | Dune')]);
eq(X.matchTitle({ t: 'QZX - Dune', k: 'movie' }, idx, 'movie', true).id, 'm2', 'beide met verschillend label');

// dubbelzinnig = geen match; jaar maakt het eenduidig
idx = idxOf([], [mv('d1', 'Dune', { year: 2021 }), mv('d2', 'QZX - Dune', { year: 1984 })]);
eq(X.matchTitle({ t: 'EX - Dune', k: 'movie' }, idx, 'movie', true), null, 'twee kandidaten zonder jaar: geen match');
eq(X.matchTitle({ t: 'EX - Dune', k: 'movie', y: 1984 }, idx, 'movie', true).id, 'd2', 'jaar kiest er een');
eq(X.matchTitle({ t: 'EX - Dune', k: 'movie', y: 2021 }, idx, 'movie', true).id, 'd1', 'jaar kiest de andere');
// exact blijft voorrang houden
idx = idxOf([], [mv('e1', 'EX - Dune'), mv('e2', 'Dune')]);
eq(X.matchTitle({ t: 'EX - Dune', k: 'movie' }, idx, 'movie', true).id, 'e1', 'exacte titel gaat voor');
// echte titels met een dubbele punt of cijfers worden niet geplet
idx = idxOf([], [mv('h1', 'Hour')]);
eq(X.matchTitle({ t: '24 - Hour', k: 'movie' }, idx, 'movie', true), null, '24 - Hour is niet Hour');

// bevat: een paar tekens meer of minder
idx = idxOf([mv('u1', 'Unabomber Reborn')]);
eq(X.matchTitle({ t: 'QZX - Unabomber', k: 'series' }, idx, 'series', true).id, 'u1', 'bevat binnen 6 tekens');
idx = idxOf([mv('u2', 'Unabomber The Documentary Special')]);
eq(X.matchTitle({ t: 'QZX - Unabomber', k: 'series' }, idx, 'series', true), null, 'bevat te ver weg: geen match');
idx = idxOf([mv('s1', 'Dune')]);
eq(X.matchTitle({ t: 'QZX - Dunes', k: 'movie' }, idxOf([], [mv('s2', 'Dune')]), 'movie', true), null, 'korte titels: alleen exact (geen bevat onder 5 tekens)');
idx = idxOf([mv('u3', 'Unabomber Reborn'), mv('u4', 'Unabomber Origin')]);
eq(X.matchTitle({ t: 'QZX - Unabomber', k: 'series' }, idx, 'series', true), null, 'twee bevat-kandidaten: geen match');

// index zonder loose-map (oudere cache) breekt niet
const old = { movie: { dune: [mv('o', 'Dune')] }, series: {}, tmdb: { movie: {}, series: {} } };
eq(X.matchTitle({ t: 'QZX - Dune', k: 'movie' }, old, 'movie', true).id, 'o', 'oude index zonder loose-map: via de titel zonder label, zonder fout');

// zonder 4e argument verandert er niets (alle bestaande aanroepers)
idx = idxOf([mv('a', 'UNABOMBER')]);
eq(X.matchTitle({ t: 'QZX - UNABOMBER', k: 'series' }, idx, 'series'), null, 'standaard exact');
console.log('Build 220: ' + n + ' controles ok');
process.exit(0);
