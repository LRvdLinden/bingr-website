'use strict';
// Build 195/196: "Nieuwe aflevering" in Verder kijken (web/js/build195.js).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
global.window = globalThis;
(0, eval)(fs.readFileSync(path.join(__dirname, '..', '..', 'web', 'js', 'build195.js'), 'utf8'));
const P = globalThis.B.b195;
const ep = (s, n) => ({ id: 'e' + s + n, season: s, number: n });
const season = (s, n) => Array.from({ length: n }, (_, i) => ep(s, i + 1));
const seen = (...l) => { const set = new Set(l.map((e) => e.id)); return (e) => set.has(e.id); };

// bij met seizoen 1, seizoen 2 begint: S2 E1 is nieuw
const all = season(1, 3).concat(season(2, 2));
assert.deepStrictEqual(P.next(all, seen(...season(1, 3))), ep(2, 1));
// bij in het laatste seizoen, nieuwe aflevering erachter
assert.deepStrictEqual(P.next(season(1, 4), seen(...season(1, 3))), ep(1, 4));
// niets gekeken: geen tegel
assert.strictEqual(P.next(all, seen()), null);
// alles gezien: niets nieuws
assert.strictEqual(P.next(all, seen(...all)), null);
// build 196: overgeslagen eerdere aflevering (S1 E2 mist) geeft wel een tegel: de eerste ongeziene na de laatst geziene
assert.deepStrictEqual(P.next(all, seen(ep(1, 1), ep(1, 3))), ep(2, 1));
// laatst gekeken S2 E2: niets erna, dus geen tegel, ook al ontbreken S1 E2 en S2 E1
assert.strictEqual(P.next(all, seen(ep(1, 1), ep(2, 2))), null);
// laatst gekeken S1 E3 terwijl S1 E2 en S2 hierna nog ongezien zijn: de eerste ongeziene erna
assert.deepStrictEqual(P.next(all, seen(ep(1, 3))), ep(2, 1));
// een geziene aflevering direct na de laatst geziene bestaat niet: de eerste ongeziene erna wordt de tegel
assert.deepStrictEqual(P.next(season(1, 5), seen(ep(1, 1), ep(1, 3))), ep(1, 4));
// niets gezien na het laatst geziene: geen tegel
assert.strictEqual(P.next(season(1, 3), seen(ep(1, 3))), null);
// specials (seizoen 0) als enige gezien telt niet als gekeken
assert.strictEqual(P.next([ep(0, 1), ep(0, 2)].concat(season(1, 2)), seen(ep(0, 2))), null);
// seizoen overgeslagen: de aflevering na de laatst geziene is de tegel (zoals Apple)
assert.deepStrictEqual(P.next(season(1, 2).concat(season(3, 2)), seen(...season(1, 2))), ep(3, 1));
// specials (seizoen 0) tellen niet, ook niet als gezien of ongezien
assert.deepStrictEqual(P.next([ep(0, 1)].concat(season(1, 3)), seen(ep(1, 1), ep(1, 2))), ep(1, 3));
assert.strictEqual(P.next([ep(0, 1), ep(1, 1)], seen(ep(0, 1))), null);
// onsortere invoer en dubbele afleveringen
const messy = [ep(2, 1), ep(1, 2), ep(1, 1), ep(1, 2), null, undefined];
assert.deepStrictEqual(P.ordered(messy).map((e) => e.season + '-' + e.number), ['1-1', '1-2', '2-1']);
assert.deepStrictEqual(P.next(messy, seen(ep(1, 1), ep(1, 2))), ep(2, 1));
// leeg / rommel
assert.strictEqual(P.next([], seen()), null);
assert.strictEqual(P.next(null, () => true), null);
// label
assert.strictEqual(P.label(ep(2, 5), 'nl'), 'Nieuwe aflevering S2E5');
assert.strictEqual(P.label(ep(2, 5), 'en'), 'New episode S2E5');
// weggehaald: alleen een nieuwere aflevering dan de weggehaalde brengt de tegel terug
assert.strictEqual(P.dismissKey(ep(2, 1)), '2-1');
assert.strictEqual(P.isDismissed(ep(2, 1), '2-1'), true);
assert.strictEqual(P.isDismissed(ep(1, 9), '2-1'), true);
assert.strictEqual(P.isDismissed(ep(2, 2), '2-1'), false);
assert.strictEqual(P.isDismissed(ep(3, 1), '2-1'), false);
assert.strictEqual(P.isDismissed(ep(1, 1), undefined), false);
const c = [{ key: 's|a', ep: ep(2, 1) }, { key: 's|a', ep: ep(2, 1) }, { key: 's|b', ep: ep(1, 4) }, { key: 's|c', ep: ep(3, 1) }];
assert.deepStrictEqual(P.entries(c, {}, (k) => k === 's|b').map((x) => x.key), ['s|a', 's|c']);
assert.deepStrictEqual(P.entries(c, { 's|a': '2-1' }).map((x) => x.key), ['s|b', 's|c']);
assert.deepStrictEqual(P.entries([{ key: 's|a', ep: ep(2, 2) }], { 's|a': '2-1' }).map((x) => x.key), ['s|a']);
// build 196: telling voor de banner (zelfde regel als next)
assert.strictEqual(P.count(season(1, 5), seen(ep(1, 2))), 3);
assert.strictEqual(P.count(season(1, 5), seen(ep(1, 1), ep(1, 3))), 2); // E2 overgeslagen telt niet, E4 en E5 wel
assert.strictEqual(P.count(all, seen(ep(1, 3))), 2); // S2 E1 en E2
assert.strictEqual(P.count(season(1, 3), seen(ep(1, 3))), 0);
assert.strictEqual(P.count(season(1, 3), seen()), 0); // niets gekeken: geen banner
assert.strictEqual(P.count([ep(0, 1), ep(0, 2)].concat(season(1, 2)), seen(ep(0, 2))), 0); // specials tellen niet
assert.strictEqual(P.count([ep(0, 1)].concat(season(1, 3)), seen(ep(1, 1))), 2);
assert.strictEqual(P.count(null, () => true), 0);
assert.strictEqual(P.count(messy, seen(ep(1, 1))), 2);
console.log('build195_test: ok');
