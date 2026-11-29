'use strict';
// Build 194: ingebouwde categorie "Terugkijken" in Live TV en de tv-gids (web/js/build194.js).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
global.window = globalThis;
const root = path.join(__dirname, '..', '..', 'web');
(0, eval)(fs.readFileSync(path.join(root, 'js', 'build194.js'), 'utf8'));
const P = globalThis.B.b194;
const names = (l) => l.map((c) => c.id);

// alleen zenders met terugkijken, op volgorde van de lijsten (actieve server eerst)
const a = [{ id: 'a1', name: 'NPO 1', catchupDays: 3 }, { id: 'a2', name: 'Eurosport', catchupDays: 0 }, { id: 'a3', name: 'RTL 4', catchupDays: 3 }];
const b = [{ id: 'b1', name: 'SBS 6', catchupDays: 5 }, { id: 'b2', name: 'Veronica', catchupDays: 0 }];
assert.deepStrictEqual(names(P.channels([a, b])), ['a1', 'a3', 'b1']);
// zelfde zender op twee servers = één, de eerste (actieve server) telt
const c = [{ id: 'c1', name: 'npo 1', catchupDays: 5 }, { id: 'c2', name: 'NPO 2', catchupDays: 5 }];
assert.deepStrictEqual(names(P.channels([a, c])), ['a1', 'a3', 'c2']);
// eigen sleutelfunctie (B.xs.chanKey in de speler): "NPO 1 HD" en "NPO 1" zijn dezelfde zender
const key = (x) => String(x.name).replace(/\s*(HD|UHD)$/i, '').toLowerCase();
assert.deepStrictEqual(names(P.channels([[{ id: 'h', name: 'NPO 1 HD', catchupDays: 2 }], a], key)), ['h', 'a3']);
// dubbel binnen één lijst telt ook één keer
assert.deepStrictEqual(names(P.channels([[{ id: 'x', name: 'Q', catchupDays: 1 }, { id: 'y', name: 'Q', catchupDays: 1 }]])), ['x']);
// geen zenders met terugkijken, lege/ontbrekende lijsten, rommel: niets, geen fout
assert.deepStrictEqual(P.channels([[{ id: 'z', name: 'Z', catchupDays: 0 }], null, undefined, [null, {}]]), []);
assert.deepStrictEqual(P.channels(null), []);
assert.deepStrictEqual(P.channels([]), []);
// catchupDays als tekst of negatief telt niet als terugkijken
assert.deepStrictEqual(P.channels([[{ id: 'n', name: 'N', catchupDays: -1 }]]), []);
// zender zonder naam: geen sleutel, wel meenemen (niet samenvoegen met andere zonder naam)
assert.strictEqual(P.channels([[{ id: 'p', catchupDays: 1 }, { id: 'q', catchupDays: 1 }]]).length, 2);
// de groep verschijnt alleen met minstens één zender
assert.strictEqual(P.show([]), false);
assert.strictEqual(P.show(null), false);
assert.strictEqual(P.show([a[0]]), true);
// de sleutel botst niet met de andere ingebouwde groepen
['@fav', '@recent', '*'].forEach((k) => assert.notStrictEqual(P.KEY, k));
assert.ok(!P.KEY.startsWith('collection:'));

// MARK: tweeling-koppeling (zelfde zender zonder terugkijken <-> dezelfde mét terugkijken, dezelfde server)
assert.strictEqual(P.normName('NPO 1 HD'), 'npo1');
assert.strictEqual(P.normName('NPO 1 [Catch-up]'), 'npo1');
assert.strictEqual(P.normName('RTL 4 UHD (Replay)'), 'rtl4');
assert.strictEqual(P.normName('Eén FHD'), 'een');
assert.strictEqual(P.normName('Sport 1 4K'), 'sport1');
assert.strictEqual(P.normName('Ned 1 SD'), 'ned1');
assert.notStrictEqual(P.normName('Discovery HD'), P.normName('Discovery Science'), 'andere zender blijft anders');
assert.strictEqual(P.normName(null), '');
assert.strictEqual(P.normName('NPO 1 {Timeshift}'), 'npo1');
assert.strictEqual(P.normName('NPO 1 | Catch-up'), 'npo1');
assert.strictEqual(P.normName('NPO 1 | HD'), 'npo1');
assert.strictEqual(P.normName('RTL 5 HEVC'), 'rtl5');
assert.strictEqual(P.normName('RTL 5 H265 RAW'), 'rtl5');
assert.strictEqual(P.normName('REC 1'), 'rec1', 'rec is geen label meer');
assert.strictEqual(P.normName('Sport 1 [rec]'), 'sport1rec', 'rec is geen label meer');
const srv = [
  { id: '1', name: 'RTL 4 UHD', epgID: 'rtl4.nl', catchupDays: 0 },
  { id: '2', name: 'RTL 4 [Catch-up]', epgID: 'rtl4.nl', catchupDays: 3 },
  { id: '3', name: 'NPO 1 HD', epgID: '', catchupDays: 0 },
  { id: '4', name: 'NPO 1 FHD [Catch-up]', epgID: '', catchupDays: 5 },
  { id: '5', name: 'SBS 6', epgID: 'sbs6.nl', catchupDays: 0 },
  { id: '6', name: 'SBS 6 [Catch-up]', epgID: 'sbs6.nl', catchupDays: 3 },
  { id: '7', name: 'SBS 6 HD [Catch-up]', epgID: 'sbs6.nl', catchupDays: 3 },
  { id: '8', name: 'Veronica', epgID: 'veronica.nl', catchupDays: 0 },
  { id: '9', name: 'Qmusic HD', epgID: '', catchupDays: 0 },
  { id: '10', name: 'Qmusic [Catch-up]', epgID: '', catchupDays: 2 },
  { id: '11', name: 'Qmusic HD [Catch-up]', epgID: '', catchupDays: 2 },
  { id: '12', name: 'Film1', epgID: 'film1.nl', catchupDays: 0 },
  { id: '13', name: 'Film1 [Catch-up]', epgID: 'andere.id', catchupDays: 4 },
];
const idx = P.twinIndex(srv);
const tw = (c) => { const t = P.twin(c, idx); return t ? t.id : null; };
assert.strictEqual(tw(srv[0]), '2', 'zelfde epg-id, één kandidaat');
assert.strictEqual(tw(srv[2]), '4', 'zonder epg-id: genormaliseerde naam');
assert.strictEqual(tw(srv[4]), null, 'epg-id: twee kandidaten = geen match');
assert.strictEqual(tw(srv[7]), null, 'geen tweeling');
assert.strictEqual(tw(srv[8]), null, 'naam: twee kandidaten = geen match');
assert.strictEqual(tw(srv[11]), '13', 'ander epg-id maar zelfde naam: epg-id van de zender zelf heeft geen kandidaat, dan naam');
assert.strictEqual(tw(srv[1]), null, 'een zender met terugkijken heeft geen tweeling nodig');
assert.strictEqual(P.twin(null, idx), null);
assert.strictEqual(P.twin(srv[0], null), null);
// andere server = geen match: de index bevat alleen de zenders van één server
assert.strictEqual(P.twin(srv[7], P.twinIndex([{ id: 'x', name: 'Veronica', epgID: 'veronica.nl', catchupDays: 3 }])).id, 'x', 'dezelfde server (index van die server): wel');
assert.strictEqual(P.twin(srv[7], P.twinIndex([])), null);
// te korte naam (minder dan 3 tekens na het opschonen) wordt niet gekoppeld
assert.strictEqual(P.twin({ id: 'a', name: 'Q2', catchupDays: 0 }, P.twinIndex([{ id: 'b', name: 'Q2 [Catch-up]', catchupDays: 3 }])), null);
assert.strictEqual(P.twin({ id: 'a', name: 'HD', catchupDays: 0 }, P.twinIndex([{ id: 'b', name: '4K [Catch-up]', catchupDays: 3 }])), null);

// MARK: spoelen bij terugkijken zonder bekende duur
const prog = { start: 1000000, end: 1000000 + 3600000, title: 'x' };   // 1 uur
assert.strictEqual(P.catchupDuration(prog, 1000000 + 7200000), 3600, 'afgelopen: programmalengte');
assert.strictEqual(P.catchupDuration(prog, 1000000 + 600000), 600, 'lopend: tot nu');
assert.strictEqual(P.catchupDuration({ start: 5, end: 5 }, 10), 0);
assert.strictEqual(P.catchupDuration(null, 10), 0);
assert.strictEqual(P.catchupSeek(1200, 3600), 1200);
assert.strictEqual(P.catchupSeek(-30, 3600), 0, 'niet voor het begin');
assert.strictEqual(P.catchupSeek(9999, 3600), 3595, 'niet in de laatste 5 s');
assert.strictEqual(P.catchupSeek(10, 3), 0, 'korter dan de marge');
assert.strictEqual(P.catchupSeek(NaN, 3600), 0);
const at = P.catchupProgramAt(prog, 1200);
assert.strictEqual(at.start, 1000000 + 1200000);
assert.strictEqual(at.end, prog.end);
assert.strictEqual(prog.start, 1000000, 'origineel niet gewijzigd');
assert.strictEqual(P.catchupProgramAt(prog, 0).start, prog.start);
// bruikbare duur van de stream
assert.strictEqual(P.durationKnown(0, 3600), false);
assert.strictEqual(P.durationKnown(Infinity, 3600), false);
assert.strictEqual(P.durationKnown(NaN, 3600), false);
assert.strictEqual(P.durationKnown(40, 3600), false, 'groeiende buffer-duur telt niet');
assert.strictEqual(P.durationKnown(3590, 3600), true);
assert.strictEqual(P.durationKnown(1800, 3600), true);
assert.strictEqual(P.durationKnown(120, 0), true, 'zonder programmalengte: de duur van de stream');
const pl = fs.readFileSync(path.join(root, 'js', 'player.js'), 'utf8');
assert.ok(pl.includes('function vSeek(') && pl.includes('B.b194.catchupProgramAt') && /vSeek\(seeking\)/.test(pl) && pl.includes('vSeek(t)') && pl.includes('vSeek(to)'), 'player: spoelen via vSeek (balk, pijltjes, Home/End)');
assert.ok(!/engine\.seek\(seeking\)/.test(pl), 'player: geen rechtstreeks engine.seek(seeking) meer');

// de speler laadt de logica en gebruikt hem in Live TV (lijst) en de tv-gids
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(/js\/build194\.js\?v=\d+/.test(index), 'index.html laadt build194.js');
const lib = fs.readFileSync(path.join(root, 'js', 'library.js'), 'utf8');
assert.ok(/Lib\.catchupChannel\s*=/.test(lib) && /ch = Lib\.catchupChannel\(ch\);\s*\n\s*var src = catchSrc\(ch\);\s*\n\s*if \(!ch \|\| !p/.test(lib), 'canCatchup gebruikt de tweeling');
const sup = fs.readFileSync(path.join(root, 'js', 'support.js'), 'utf8');
assert.ok(sup.includes('tweelingzender') && sup.includes('cu[2]'), 'diagnose: aantal via tweelingzender');
const gd = fs.readFileSync(path.join(root, 'js', 'guide.js'), 'utf8');
assert.ok(gd.includes('Lib.catchupChannel(ch).catchupDays') && gd.includes('Lib.catchupChannel(c)'), 'gids: dagen en archief via de tweeling');
for (const f of ['guide.js', 'screens.js']) {
  const s = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  assert.ok(s.includes('B.b194.KEY') && s.includes('B.b194.channels') && s.includes('B.b194.show'), f + ' gebruikt build194');
  assert.ok(/Terugkijken/.test(s) && /L\('Catch-up'\)/.test(s), f + ': NL Terugkijken en EN Catch-up');
}
console.log('build194_test ok');
