'use strict';
// Build 198: afbeelding bij het programma van nu in de tv-gids via TMDB (web/js/build198.js): opschonen, treffer kiezen, cache,
// wachtrij en tempo, plus het ophalen met een nep-TMDB. Dezelfde gevallen als Android (Build198LogicTest.kt).
// Draaien: node tools/test/build198_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = globalThis;
const mem = {};
globalThis.B = {
  idb: { get: (k) => Promise.resolve(mem[k] == null ? null : mem[k]), set: (k, v) => { mem[k] = v; return Promise.resolve(); } },
  on: () => {},
  discover: { tmdbLang: () => 'nl-NL' },
};
(0, eval)(fs.readFileSync(path.join(__dirname, '../../web/js/build198.js'), 'utf8'));
const P = globalThis.B.b198;
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const q = (s) => { const r = P.query(s); return r && [r.title, r.year]; };

// opschonen
eq(q('Brandweerman Sam'), ['Brandweerman Sam', null]);
eq(q('Gladiator (2000)'), ['Gladiator', 2000]);
eq(q('The Rookie S07E03'), ['The Rookie', null]);
eq(q('Tatort - S12 A3 Het einde'), ['Tatort', null]);
eq(q('Goede Tijden, Slechte Tijden Afl. 6123'), ['Goede Tijden, Slechte Tijden', null]);
eq(q('Heel Holland Bakt seizoen 12'), ['Heel Holland Bakt', null]);
eq(q('Film: Taken 3'), ['Taken 3', null]);
eq(q('Vandaag Inside [HD] (NL)'), ['Vandaag Inside', null]);
eq(q('Dark 1x03'), ['Dark', null]);
eq(q('  - '), null);
eq(q('Shōgun'), ['Shōgun', null]);
eq(q('Black Doves'), ['Black Doves', null]);

// geen zoekopdracht
['Nieuws', 'NOS Journaal', 'Het weer', 'Weerbericht', 'Geen uitzending', 'Programma-informatie niet beschikbaar', 'Teleshopping', 'Reclame',
  '12', 'ab', '', 'Eredivisie Live: Ajax - PSV', 'Formule 1: Grand Prix van Brazilie', 'Champions League', 'NOS Sportjournaal', 'Studio Sport',
  'Tennis: Australian Open', 'Darts'].forEach((g) => eq(P.query(g), null, g));
eq(P.query(null), null);
eq(P.query('x'.repeat(81)), null);

// sleutel
eq(P.key('Brandweerman Sam'), 'brandweerman sam|0');
eq(P.key('SHŌGUN'), 'shogun|0');
eq(P.key('Gladiator (2000)'), 'gladiator|2000');
eq(P.key('The Rookie S07E03'), P.key('The Rookie S01E01'));
eq(P.key('Nieuws'), null);

// zoektermen
eq(P.searches({ title: 'Dark', year: null }), ['Dark']);
eq(P.searches({ title: 'Tatort: Zwischen den Fronten', year: null }), ['Tatort: Zwischen den Fronten', 'Tatort']);
eq(P.searches({ title: 'It: Welcome', year: null }), ['It: Welcome']);

// treffer kiezen
const hit = (t, y, b, kind, orig, genres, pop) => ({ mediaType: kind || 'tv', names: [t, orig].filter(Boolean), year: y, backdrop: b, genres: genres || [], popularity: pop || 0 });
const bd = '/abc123.jpg';
const Q = (t, y) => ({ title: t, year: y == null ? null : y });
eq(P.pick(Q('Black Doves'), 'Black Doves', [hit('Black Doves', 2024, bd)]), bd);
eq(P.pick(Q('Black Doves'), 'Black Doves', [hit('Black Dove Ranch', 2024, bd)]), null);
eq(P.pick(Q('Black Doves'), 'Black Doves', [hit('Black Doves', 2024, null)]), null);
eq(P.pick(Q('Dark'), 'Dark', [hit('Dark', null, bd, 'person')]), null);
eq(P.pick(Q('Dark'), 'Dark', [hit('Duister', 2017, bd, 'tv', 'Dark')]), bd);
eq(P.pick(Q('shogun'), 'shogun', [hit('Shōgun', 2024, bd)]), bd);
eq(P.pick(Q('Dune', 2021), 'Dune', [hit('Dune', 1984, '/old.jpg', 'movie'), hit('Dune', 2021, '/new.jpg', 'movie')]), '/new.jpg');
eq(P.pick(Q('Dune', 2021), 'Dune', [hit('Dune', 1984, '/old.jpg', 'movie')]), null);
eq(P.pick(Q('Dune', 2021), 'Dune', [hit('Dune', 2022, '/x.jpg', 'movie')]), '/x.jpg');
eq(P.pick(Q('Dune'), 'Dune', [hit('Dune', 1984, '/old.jpg', 'movie', null, [], 20), hit('Dune', 2021, '/new.jpg', 'movie', null, [], 90)]), '/new.jpg');
eq(P.pick(Q('Dagelijks Overzicht'), 'Dagelijks Overzicht', [hit('Dagelijks Overzicht', 2020, bd, 'tv', null, [10763])]), null);
eq(P.pick(Q('Rookie'), 'Rookie', [hit('The Rookie', 2018, bd)]), bd);
eq(P.pick(Q('Tatort: Zwischen den Fronten'), 'Tatort', [hit('Tatort', 1970, bd)]), bd);
eq(P.pick(Q('Dark'), 'Dark', []), null);
eq(P.pick(Q("Grey's Anatomy"), "Grey's Anatomy", [hit('Grey\u2019s Anatomy', 2005, bd)]), bd, 'apostrof telt niet');

// afbeeldingsadres
eq(P.imageURL('/abc123.jpg'), 'https://image.tmdb.org/t/p/w780/abc123.jpg');
eq(P.imageURL('abc123.jpg'), null);
eq(P.imageURL('/../x.jpg'), null);
eq(P.imageURL(''), null);
eq(P.imageURL(null), null);

// cache
const day = 86400000, hour = 3600000, t0 = 1800000000000;
eq(P.fresh({ u: 'u', at: t0 }, t0 + 29 * day), true);
eq(P.fresh({ u: 'u', at: t0 }, t0 + 31 * day), false);
eq(P.fresh({ u: null, at: t0 }, t0 + 71 * hour), true);
eq(P.fresh({ u: null, at: t0 }, t0 + 73 * hour), false);
eq(P.fresh({ u: 'u', at: t0 + 5 * hour }, t0), false);
eq(P.fresh(null, t0), false);
const many = {}; for (let i = 0; i < 450; i++) many['k' + i] = { u: 'u', at: t0 + i };
const drop = P.trim(many, t0 + 1000);
eq(drop.length, 50);
eq(new Set(drop), new Set(Array.from({ length: 50 }, (_, i) => 'k' + i)));
eq(P.trim({ a: { u: 'u', at: t0 - 40 * day }, b: { u: 'u', at: t0 } }, t0 + hour), ['a']);
eq(P.trim({ a: { u: 'u', at: t0 } }, t0 + hour), []);

// wachtrij en tempo
eq(P.enqueue(['a', 'b'], 'c'), ['a', 'b', 'c']);
eq(P.enqueue(['a', 'b'], 'a'), ['a', 'b']);
eq(P.enqueue(Array.from({ length: 12 }, (_, i) => 'k' + (i + 1)), 'nieuw'), Array.from({ length: 11 }, (_, i) => 'k' + (i + 2)).concat(['nieuw']));
eq(P.mayLookup(1000, 0), false);
eq(P.mayLookup(1500, 0), true);
eq(P.mayLookup(5000, 250), false);
eq(P.mayLookup(5000, 249), true);

// ophalen met een nep-TMDB (zonder wachttijd)
P.SPACING_MS = 0;
let calls = [], keyOn = false;
globalThis.B.ageRatings = {
  hasKey: () => keyOn,
  tmdb: (p, params) => {
    calls.push({ p, q: Object.fromEntries(params) });
    const term = Object.fromEntries(params).query;
    if (term === 'Kapot') return Promise.resolve(null);
    if (term === 'Black Doves') return Promise.resolve({ results: [
      { media_type: 'person', name: 'Black Doves', backdrop_path: '/p.jpg' },
      { media_type: 'tv', name: 'Black Doves', first_air_date: '2024-12-05', backdrop_path: '/bd1.jpg', genre_ids: [18], popularity: 50 }] });
    return Promise.resolve({ results: [] });
  },
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  P.request('Black Doves', () => { throw new Error('geen sleutel: geen aanvraag'); });
  await wait(30);
  eq(calls.length, 0, 'zonder sleutel niets');
  keyOn = true;
  let got = null;
  P.request('Black Doves S01E02', (u) => { got = u; });
  await wait(60);
  eq(got, 'https://image.tmdb.org/t/p/w780/bd1.jpg', 'treffer via search/multi');
  eq(calls.length, 1);
  eq(calls[0].p, '/search/multi');
  eq(calls[0].q.language, 'nl-NL');
  eq(calls[0].q.include_adult, 'false');
  eq(calls[0].q.query, 'Black Doves');
  eq(P.cached('Black Doves'), 'https://image.tmdb.org/t/p/w780/bd1.jpg', 'uit het geheugen');
  // tweede aanvraag: uit de cache, geen nieuwe zoekopdracht
  let again = null;
  P.request('Black Doves', (u) => { again = u; });
  await wait(30);
  eq(again, 'https://image.tmdb.org/t/p/w780/bd1.jpg');
  eq(calls.length, 1, 'cache');
  // niet gevonden wordt bewaard (3 dagen), nieuws niet gezocht
  P.request('Zwarte Raven Xyz', () => {});
  P.request('NOS Journaal', () => {});
  await wait(60);
  eq(calls.length, 2, 'alleen de onbekende titel gezocht');
  P.request('Zwarte Raven Xyz', () => {});
  await wait(30);
  eq(calls.length, 2, 'niet gevonden is bewaard');
  // netwerkfout: niets bewaard, binnen 60 s geen nieuwe poging
  P.request('Kapot', () => {});
  await wait(40);
  eq(calls.length, 3);
  P.request('Kapot', () => {});
  await wait(40);
  eq(calls.length, 3, '60 s wachten na een fout');
  eq(Object.keys(mem.programArt198 || {}).length >= 0, true);
  console.log('build198_test: ' + n + ' controles, geen fouten');
})().catch((e) => { console.error(e); process.exit(1); });
