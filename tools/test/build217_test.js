'use strict';
// Build 217: genrefilter (web/js/genrefilter.js): meerdere genres, EN-combinatie, opties met aantallen, URL-parameter, knoptekst.
// Draaien: node tools/test/build217_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = globalThis;
(0, eval)(fs.readFileSync(path.join(__dirname, '../../web/js/genrefilter.js'), 'utf8'));
const G = globalThis.B.genreFilter;
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const valid = (k) => ['action', 'comedy', 'drama', 'horror'].includes(k);

// parse / serialize
eq(G.parse('action,comedy', valid), ['action', 'comedy'], 'twee genres');
eq(G.parse(' Action , comedy,action,bogus', valid), ['action', 'comedy'], 'hoofdletters, dubbele en onbekende eruit');
eq(G.parse('', valid), [], 'leeg');
eq(G.parse(undefined, valid), [], 'undefined');
eq(G.parse(null, valid), [], 'null');
eq(G.parse(['a', 'b'].join(','), null).length, 2, 'zonder validatie');
eq(G.parse('a,b,c,d,e,f,g,h,i,j', null).length, G.MAX, 'hooguit MAX');
eq(G.serialize(['action', 'comedy']), 'action,comedy', 'serialize');
eq(G.serialize([]), '', 'serialize leeg');

// toggle
eq(G.toggle([], 'action'), ['action'], 'aanzetten');
eq(G.toggle(['action'], 'comedy'), ['action', 'comedy'], 'tweede erbij');
eq(G.toggle(['action', 'comedy'], 'action'), ['comedy'], 'eerste eraf');
const sel = ['x']; G.toggle(sel, 'y'); eq(sel, ['x'], 'toggle verandert de oude lijst niet');
eq(G.toggle(G.parse('a,b,c,d,e,f,g,h', null), 'z').length, G.MAX, 'niet meer dan MAX');

// keysList, counts, filter
const items = [{ t: 'A' }, { t: 'B' }, { t: 'C' }, { t: 'D' }, { t: 'E' }];
const keys = { A: ['action', 'comedy'], B: ['comedy'], C: ['action'], D: [], E: ['drama', 'action', 'comedy'] };
const lists = G.keysList(items, (x) => keys[x.t]);
eq(lists[3], [], 'titel zonder genres');
eq(G.keysList(items, () => { throw new Error('boem'); }), [[], [], [], [], []], 'fout in keysFn = lege lijst');
eq(G.keysList(items, () => null)[0], [], 'null = lege lijst');
const counts = G.counts(lists);
eq(counts, { action: 3, comedy: 3, drama: 1 }, 'aantallen');
eq(G.filter(items, lists, []), items, 'zonder keuze: dezelfde lijst');
eq(G.filter(items, lists, ['action']).map((x) => x.t), ['A', 'C', 'E'], 'één genre');
eq(G.filter(items, lists, ['action', 'comedy']).map((x) => x.t), ['A', 'E'], 'EN: beide genres');
eq(G.filter(items, lists, ['action', 'comedy', 'drama']).map((x) => x.t), ['E'], 'drie genres');
eq(G.filter(items, lists, ['horror']), [], 'geen treffers');
eq(G.filter(items, lists, undefined), items, 'undefined = alles');

// opties: grootste eerst, bij gelijk aantal de vaste volgorde
const order = ['action', 'comedy', 'drama', 'horror'];
eq(G.options(counts, order, [], []).map((o) => o.key + ':' + o.count), ['action:3', 'comedy:3', 'drama:1'], 'volgorde en aantallen');
eq(G.options(counts, ['comedy', 'action'], [], []).map((o) => o.key), ['comedy', 'action', 'drama'], 'gelijk aantal volgens order');
eq(G.options(counts, order, ['drama'], []).find((o) => o.key === 'drama').on, true, 'gekozen staat aan');
eq(G.options(counts, order, ['horror'], []).find((o) => o.key === 'horror'), { key: 'horror', count: 0, on: true }, 'gekozen met aantal 0 blijft zichtbaar');
eq(G.options(counts, order, [], ['action']).map((o) => o.key), ['comedy', 'drama'], 'eigen genre van de categorie weg');
eq(G.options({ comedy: 0 }, order, [], []), [], 'aantal 0 en niet gekozen: weg');
eq(G.options({}, order, [], []), [], 'geen genres');
eq(G.options(undefined, undefined, undefined, undefined), [], 'alles undefined');

// knoptekst
eq(G.label('Genre', []), 'Genre', 'zonder keuze');
eq(G.label('Genre', ['a', 'b']), 'Genre · 2', 'met twee genres');
eq(G.label('Genre'), 'Genre', 'undefined');

console.log('build217_test: ' + n + ' controles ok');
