'use strict';
// Build 197: nergens meer emoji in de webspeler (web/js, web/css, web/index.html). Avatars zijn pictogrammen (SVG uit ui.js):
// symboolnamen als sleutel, oude emoji uit opgeslagen/gesynchroniseerde profielen worden omgezet, er gaat geen emoji-veld meer
// naar de server, en de bronscan (tools/check_no_emoji.py) vindt geen emoji. Draaien: node tools/test/build197_test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const WEB = path.join(__dirname, '../../web/js');
const ls = new Map();
global.window = globalThis;
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k), key: (i) => [...ls.keys()][i], get length() { return ls.size; } };
globalThis.document = { readyState: 'complete', hidden: false, visibilityState: 'visible', documentElement: { getAttribute: () => null }, addEventListener: () => {}, createElement: () => ({}) };
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'nl-NL', onLine: true }, configurable: true });
globalThis.setInterval = () => 0;
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('core.js');
load('syncmerge.js');
load('sync.js');
const D = globalThis.B.data;
const cp = (...c) => String.fromCodePoint(...c);

// 24 symbolen, allemaal met een pictogram uit ui.js
const ui = fs.readFileSync(path.join(WEB, 'ui.js'), 'utf8');
assert.strictEqual(D.symbols.length, 24);
D.symbols.forEach((s) => {
  const name = D.symbolIcon[s];
  assert.ok(name, 'pictogram voor ' + s);
  assert.ok(new RegExp('\\n\\s+' + name + ': \'<').test(ui), 'ui.js heeft het icoon ' + name + ' voor ' + s);
});
assert.deepStrictEqual(Object.keys(D.symbolIcon).sort(), D.symbols.slice().sort());

// avatar uit het gedeelde formaat
assert.deepStrictEqual(D.avatar({ avatar: { symbol: 'film', colorIndex: 3 } }), { kind: 'icon', value: 'film', colorIndex: 3 });
assert.deepStrictEqual(D.avatar({ avatar: { symbol: 'kid05', colorIndex: 1 } }), { kind: 'kid', value: 'kid05', colorIndex: 1 });
assert.strictEqual(D.avatar({ avatar: { symbol: 'tv.fill', colorIndex: 0 } }).value, 'tv', 'onbekende naam = tv');
assert.strictEqual(D.avatar({ avatar: { colorIndex: 0 } }).value, 'tv', 'zonder symbool = tv');
assert.strictEqual(D.avatar({ kids: true, avatar: { colorIndex: 2 } }).kind, 'kid', 'kinderprofiel zonder symbool = figuurtje');
// oude emoji (alleen codepunten in de test)
assert.strictEqual(D.avatar({ avatar: { emoji: cp(0x1F680), colorIndex: 0 } }).value, 'forward');
assert.strictEqual(D.avatar({ avatar: { symbol: 'zz', emoji: cp(0x1F4FA), colorIndex: 0 } }).value, 'tv', 'symbool wint van emoji-veld');
assert.strictEqual(D.canonicalSymbol(cp(0x2764, 0xFE0F)), 'heart');
assert.strictEqual(D.canonicalSymbol(cp(0x2602, 0xFE0F)), 'umbrella');
assert.strictEqual(D.canonicalSymbol(cp(0x25B6, 0xFE0F)), 'play');
assert.strictEqual(D.canonicalSymbol(cp(0x1F3C6)), 'crown');
assert.strictEqual(D.canonicalSymbol(''), 'tv');
assert.strictEqual(D.canonicalSymbol('hare'), 'hare');
[0x1F4FA, 0x1F310, 0x26BD, 0x1F451, 0x1F525, 0x1F3AC, 0x1F37F, 0x2B50, 0x1F3AE, 0x1F319, 0x26A1, 0x2764, 0x1F3B5, 0x1F3C6, 0x1F430, 0x1F981,
  0x1F680, 0x1F308, 0x1F3AD, 0x1F9F8, 0x1F984, 0x1F43C, 0x2615, 0x1F3A7].forEach((c) => {
  assert.ok(D.symbols.includes(D.canonicalSymbol(cp(c))), 'oude emoji ' + c.toString(16));
});

// mybingr.js: geen emoji-veld meer bij opslaan; pinpad met pictogram in plaats van wis-teken
const my = fs.readFileSync(path.join(WEB, 'mybingr.js'), 'utf8');
assert.ok(/delete avatar\.emoji/.test(my) && !/avatar\.emoji\s*=/.test(my), 'geen emoji-veld meer naar de server');
assert.ok(!/symbolEmoji/.test(my + ui + fs.readFileSync(path.join(WEB, 'sync.js'), 'utf8')), 'symbolEmoji is weg');
assert.ok(/'DEL'/.test(ui) && /U\.icon\('backspace'\)/.test(ui), 'pinpad: wissen met pictogram');

// de bronscan
const r = spawnSync('python3', ['-I', path.join(__dirname, '..', 'check_no_emoji.py'), path.join(__dirname, '../..')], { encoding: 'utf8' });
assert.strictEqual(r.status, 0, 'emoji in de bron:\n' + r.stdout.split('\n').slice(0, 15).join('\n'));


// de scan zelf faalt echt op emoji (zelftest, in een tijdelijk bestand)
const os = require('os');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'emo-'));
fs.writeFileSync(path.join(tmp, 'a.js'), 'var x = "ok ' + cp(0x1F389) + '";\n');
fs.writeFileSync(path.join(tmp, 'b.html'), '<p>&#x2713; &#128512;</p>\n');
const rr = spawnSync('python3', ['-I', path.join(__dirname, '..', 'check_no_emoji.py'), tmp], { encoding: 'utf8' });
assert.strictEqual(rr.status, 1, 'de scan moet emoji vinden');
assert.ok(/a\.js:1: U\+1F389/.test(rr.stdout) && /b\.html:1: U\+2713/.test(rr.stdout) && /U\+1F600/.test(rr.stdout), 'ook escapes gevonden');

// MARK: tv-gids (guidelogic.js): dagenrij, categoriemenu, tegels
load('guidelogic.js');
const G = globalThis.B.guideLogic;
assert.deepStrictEqual(G.dayChip(-3), { kind: 'date', key: null, past: true, today: false });
assert.deepStrictEqual(G.dayChip(-1), { kind: 'word', key: 'yesterday', past: true, today: false });
assert.deepStrictEqual(G.dayChip(0), { kind: 'word', key: 'today', past: false, today: true });
assert.deepStrictEqual(G.dayChip(1), { kind: 'word', key: 'tomorrow', past: false, today: false });
assert.deepStrictEqual(G.dayChip(4), { kind: 'date', key: null, past: false, today: false });
// categorieën: vaste volgorde, daarna collecties en groepen
const labels = { fav: 'Favorieten', recent: 'Recent', all: 'Alle zenders', catchup: 'Terugkijken' };
assert.deepStrictEqual(G.categoryEntries({ labels }).map((x) => x.key), ['*']);
assert.deepStrictEqual(G.categoryEntries({ favorites: true, recent: true, catchup: true, labels, collections: [{ key: 'collection:1', label: 'Mijn' }], groups: ['Sport', 'Nieuws'] })
  .map((x) => x.key + '=' + x.label), ['@fav=Favorieten', '@recent=Recent', '*=Alle zenders', '@catchup=Terugkijken', 'collection:1=Mijn', 'Sport=Sport', 'Nieuws=Nieuws']);
// oude teken-sleutels worden omgezet, andere blijven
assert.strictEqual(G.groupKey(String.fromCharCode(0x2605)), '@fav');
assert.strictEqual(G.groupKey(String.fromCharCode(0x27F2)), '@recent');
assert.strictEqual(G.groupKey(String.fromCharCode(0x21BA)), '@catchup');
assert.strictEqual(G.groupKey('Sport'), 'Sport');
// tegel: afbeelding alleen http(s); kleur per zender stabiel en verschillend
assert.strictEqual(G.programImage({ image: 'https://x.nl/a.jpg' }), 'https://x.nl/a.jpg');
assert.strictEqual(G.programImage({ image: 'javascript:alert(1)' }), null);
assert.strictEqual(G.programImage({ image: 'data:image/png;base64,AAAA' }), null);
assert.strictEqual(G.programImage({}), null);
assert.strictEqual(G.channelHue('Kade 24'), G.channelHue('Kade 24'));
assert.notStrictEqual(G.tileGradient('Kade 24'), G.tileGradient('Veldsport'));
assert.ok(G.channelHue('x') >= 0 && G.channelHue('x') < 360);
assert.ok(/^linear-gradient\(135deg, hsl\(\d+, 42%, 24%\)/.test(G.tileGradient('Lumo')));

// MARK: XMLTV <icon src>
load('providers.js');
const P = globalThis.B.providers || globalThis.B.P || null;
const xt = (ms) => new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000';
const t0 = Date.now() - 1800000;
const xml = (icon) => '<tv><programme start="' + xt(t0) + '" stop="' + xt(t0 + 3600000) + '" channel="a.nl"><title>Film</title>' + icon + '</programme>' +
  '<programme start="' + xt(t0 + 3600000) + '" stop="' + xt(t0 + 7200000) + '" channel="a.nl"><title>Zonder</title></programme></tv>';
const PR = P && P.parseXMLTV ? P : globalThis.B.P;
const out = PR.parseXMLTV(xml('<icon src="https://img.example/a.jpg?x=1&amp;y=2" width="320"/>'));
assert.strictEqual(out['a.nl'][0].image, 'https://img.example/a.jpg?x=1&y=2', 'icon src gelezen (entiteiten omgezet)');
assert.ok(!('image' in out['a.nl'][1]), 'zonder icon geen veld (compatibele cache)');
assert.ok(!('image' in PR.parseXMLTV(xml('<icon src="javascript:alert(1)"/>'))['a.nl'][0]), 'geen javascript:-url');
assert.ok(!('image' in PR.parseXMLTV(xml('<icon src="data:image/png;base64,AA"/>'))['a.nl'][0]), 'geen data:-url');

// guide.js gebruikt menu, dagenrij en tegels en heeft de oude losse knoppen niet meer
const gj = fs.readFileSync(path.join(WEB, 'guide.js'), 'utf8');
assert.ok(/gd-menubtn/.test(gj) && /gd-pop/.test(gj) && /G\.dayChip/.test(gj) && /function tile\(/.test(gj) && /G\.categoryEntries/.test(gj));
assert.ok(!/select\.lv-select\.gd-group/.test(gj) && !/gd-listbtn/.test(gj), 'geen losse categoriekiezer of lijstknop meer');
assert.ok(/Escape/.test(gj) && /aria-haspopup/.test(gj) && /aria-expanded/.test(gj), 'popover: toegankelijk');
// de nieuwe teksten bestaan in alle talen
globalThis.window.BINGR_STRINGS = {};
load('strings-b197.js');
['ar', 'de', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'tr', 'zh-Hans'].forEach((l) => ['Menu', 'Grid', 'List', 'Layout'].forEach((k) => assert.ok(globalThis.window.BINGR_STRINGS[l][k], l + ' ' + k)));
console.log('build197_test: ok');
