// Build 226: BingrTV (eigen content van Bingr). Pure logica van web/js/build226.js: wanneer zichtbaar, lijst van de server,
// kwaliteit (1080p op zwakke apparaten), kanaal en serie uit een item, platform en apparaat, sessie-events, watermerk;
// plus de categorie in de keuze van de tv-gids (guidelogic.js) en de afspeelregel voor de links (player.js playPlan).
// Draaien: node tools/test/build226_test.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '../../web/js');
global.window = globalThis;
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('build226.js'); load('guidelogic.js');
const B = globalThis.B, X = B.b226, G = B.guideLogic;

// MARK: zichtbaarheid
assert.ok(X.isEnabled(undefined) && X.isEnabled(null) && X.isEnabled(true), 'standaard aan');
assert.ok(!X.isEnabled(false) && !X.isEnabled('false'), 'uitgezet');
assert.ok(X.allowed({ servers: 1, kids: false, enabled: true }), 'met een server');
assert.ok(X.allowed({ servers: 3, kids: false, enabled: undefined }), 'standaard aan zonder bewaarde waarde');
assert.ok(!X.allowed({ servers: 0, kids: false, enabled: true }), 'zonder server niet');
assert.ok(!X.allowed({ servers: 1, kids: true, enabled: true }), 'nooit in een kinderprofiel');
assert.ok(!X.allowed({ servers: 1, kids: false, enabled: false }), 'uitgezet in Instellingen');
assert.ok(!X.allowed(null) && !X.allowed({}), 'niets bekend = niet tonen');
assert.strictEqual(X.STORE_KEY, 'bingrtv.enabled');

// MARK: lijst van de server
const raw = (id, o) => Object.assign({ id, title: 'Titel ' + id, description: 'Uitleg', cover: 'https://bingrtv.bingr.online/play.php?f=c&e=1&s=a',
  video: 'https://bingrtv.bingr.online/play.php?f=v&e=1&s=b', videoHd: null, sort: 10 }, o || {});
assert.strictEqual(X.parseList(null), null);
assert.strictEqual(X.parseList({ ok: false, items: [] }), null);
assert.strictEqual(X.parseList({ ok: true }), null);
let L = X.parseList({ ok: true, ttl: 21600, items: [raw('a'), raw('b', { videoHd: 'https://bingrtv.bingr.online/play.php?f=hd&e=1&s=c' }), raw('a'), raw('', {}), raw('c', { title: ' ' }),
  raw('d', { video: 'http://x/y.mp4' }), raw('e', { cover: 'javascript:alert(1)' }), null, 5] }, 1000);
assert.deepStrictEqual(L.items.map((i) => i.id), ['a', 'b', 'e'], 'dubbel, zonder titel/id, zonder https-video weg; volgorde van de server');
assert.strictEqual(L.items[2].cover, '', 'onveilige cover weg');
assert.strictEqual(L.items[1].videoHd, 'https://bingrtv.bingr.online/play.php?f=hd&e=1&s=c');
assert.strictEqual(L.items[0].videoHd, null);
assert.strictEqual(L.ttl, 21600); assert.strictEqual(L.expires, 1000 + 21600 * 1000);
assert.strictEqual(X.parseList({ ok: true, items: [] }, 5).ttl, X.DEFAULT_TTL, 'zonder ttl de standaard');
assert.strictEqual(X.parseList({ ok: true, items: [], ttl: -3 }, 5).ttl, X.DEFAULT_TTL);
assert.strictEqual(X.parseList({ ok: true, items: [raw('x', { title: 'a'.repeat(500) })] }).items[0].title.length, 200, 'titel afgekapt');
// vernieuwen
assert.ok(X.needsRefresh(null, 0, false), 'nog niet gehaald');
assert.ok(X.needsRefresh(L, 0, true), 'geforceerd (start, 403)');
assert.ok(!X.needsRefresh(L, 1000 + 3600 * 1000, false), 'na een uur nog goed');
assert.ok(X.needsRefresh(L, L.expires - X.MARGIN, false), 'bijna verlopen: vernieuwen');
assert.ok(X.needsRefresh(L, L.expires + 1, false), 'verlopen');

// MARK: kwaliteit
const it = L.items[1];
assert.strictEqual(X.videoURL(it, false), it.video);
assert.strictEqual(X.videoURL(it, true), it.videoHd, 'videoHd bij zwak apparaat');
assert.strictEqual(X.videoURL(L.items[0], true), L.items[0].video, 'geen videoHd = de gewone video');
assert.ok(X.useHd({ saver: true }), 'lichte modus');
assert.ok(X.useHd({ memory: 2 }) && X.useHd({ memory: 1 }) && X.useHd({ cores: 2 }), 'zwak apparaat');
assert.ok(!X.useHd({ memory: 8, cores: 8 }) && !X.useHd({}) && !X.useHd(null), 'sterk of onbekend: de gewone video');

// MARK: kanaal en serie
const ch = X.channel(it, false), se = X.series(it, true), ep = X.episodeItem(it, true, 'Aflevering 1');
assert.strictEqual(ch.id, 'btv:b'); assert.strictEqual(ch.name, 'BingrTV', 'zendernaam is BingrTV'); assert.strictEqual(ch.programTitle, it.title, 'videotitel = programma'); assert.strictEqual(ch.cover, it.cover, 'grote kaart: cover'); assert.strictEqual(ch.group, 'BingrTV');
assert.strictEqual(ch.streamURL, it.video); assert.strictEqual(ch.catchupDays, 0); assert.strictEqual(ch.logo, 'img/bingrtv-channel.svg', 'zenderbeeld: zwart vlak met logo');
assert.deepStrictEqual(ch._btv, { id: 'b', surface: 'live' });
assert.strictEqual(se.poster, it.cover); assert.strictEqual(se.episodes.length, 1);
assert.strictEqual(se.episodes[0].season, 1); assert.strictEqual(se.episodes[0].number, 1); assert.strictEqual(se.episodes[0].streamURL, it.videoHd);
assert.deepStrictEqual(se._btv, { id: 'b', surface: 'series' });
assert.strictEqual(ep.type, 'episode'); assert.strictEqual(ep.streamURL, it.videoHd); assert.strictEqual(ep.subtitle, 'S1:E1 · Aflevering 1');
assert.strictEqual(ep.seriesID, null);
assert.deepStrictEqual(X.infoOf(ep), { id: 'b', surface: 'series' });
assert.deepStrictEqual(X.infoOf({ type: 'live', channel: ch }), { id: 'b', surface: 'live' });
assert.strictEqual(X.infoOf({ type: 'live', channel: { id: '1' } }), null);
assert.strictEqual(X.infoOf(null), null);
assert.ok(X.isBtvId('btv:x') && !X.isBtvId('x') && !X.isBtvId(null)); assert.strictEqual(X.idOf('btv:x'), 'x'); assert.strictEqual(X.idOf('x'), null);

// MARK: afspeel-link (alleen de eigen host, https)
assert.ok(X.isTVUrl('https://bingrtv.bingr.online/play.php?f=a%2Fb.mp4&e=1&s=ab'));
assert.ok(X.isTVUrl('HTTPS://BingrTV.Bingr.Online/play.php?f=x'));
assert.ok(!X.isTVUrl('http://bingrtv.bingr.online/play.php'), 'geen http');
assert.ok(!X.isTVUrl('https://bingrtv.bingr.online.evil.com/play.php') && !X.isTVUrl('https://evil.com/?https://bingrtv.bingr.online/') && !X.isTVUrl('https://bingrtv.bingr.online@evil.com/x'), 'andere host');
assert.ok(!X.isTVUrl('') && !X.isTVUrl(null));

// MARK: platform en apparaat
assert.strictEqual(X.platform(false, false), 'web'); assert.strictEqual(X.platform(true, false), 'windows'); assert.strictEqual(X.platform(false, {}), 'windows');
assert.strictEqual(X.deviceLabel({ browser: 'Chrome', os: 'Windows' }, false), 'Chrome op Windows');
assert.strictEqual(X.deviceLabel({ browser: 'Safari', os: 'iPad' }, false), 'Safari op iPad');
assert.strictEqual(X.deviceLabel({ browser: 'Firefox', os: '' }, false), 'Firefox');
assert.strictEqual(X.deviceLabel(null, false), 'Browser');
assert.strictEqual(X.deviceLabel({ browser: 'Edge', os: 'Windows' }, true), 'Windows-app', 'in de Windows-app geen browser');
const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
assert.ok(X.deviceLabel({ browser: ua, os: 'x' }, false).length <= 40, 'nooit langer dan 40');
assert.ok(!/[^\p{L}\p{N} ,.\-_]/u.test(X.cleanDevice('Chrome/120 (x;y) <b>')), 'alleen toegestane tekens');
assert.ok(!/Mozilla|AppleWebKit|\//.test(X.deviceLabel({ browser: 'Chrome', os: 'Windows' }, false)), 'geen user-agent');

// MARK: sessie-events
const sent = []; let n = 0;
const T = X.makeTracker({ send: (b) => sent.push(b), uuid: () => 'sess-' + (++n), platform: () => 'web', device: 'Chrome op Windows' });
T.tick(); assert.strictEqual(sent.length, 0, 'zonder sessie niets');
assert.ok(T.begin('i1', 'live'));
assert.deepStrictEqual(sent[0], { action: 'event', session: 'sess-1', item: 'i1', surface: 'live', platform: 'web', device: 'Chrome op Windows', seconds: 0 }, 'begin = seconds 0');
assert.ok(!T.begin('i1', 'live'), 'zelfde item = zelfde sessie'); assert.strictEqual(sent.length, 1);
for (let i = 0; i < 59; i++) T.tick();
assert.strictEqual(sent.length, 1, 'nog geen minuut');
T.tick(); assert.strictEqual(sent.length, 2); assert.strictEqual(sent[1].seconds, 60); assert.strictEqual(sent[1].session, 'sess-1');
for (let i = 0; i < 30; i++) T.tick();
T.end(); assert.strictEqual(sent.length, 3); assert.strictEqual(sent[2].seconds, 90, 'bij stoppen de totale kijktijd');
T.end(); assert.strictEqual(sent.length, 3, 'twee keer stoppen meldt één keer');
T.begin('i2', 'series'); assert.strictEqual(sent[3].session, 'sess-2'); assert.strictEqual(sent[3].surface, 'series');
T.begin('i3', 'live'); assert.strictEqual(sent.length, 5, 'een ander item sluit de vorige af en begint een nieuwe');
assert.strictEqual(sent[4].item, 'i3'); assert.strictEqual(sent[4].session, 'sess-3');
T.end(); assert.strictEqual(sent.length, 5, 'stoppen zonder kijktijd na het begin meldt niets nieuws');
assert.strictEqual(X.eventBody({ session: 's', item: 'i', surface: 'xx' }, 'windows', 'd', 12.9).surface, 'live', 'onbekend scherm = live');
assert.strictEqual(X.eventBody({ session: 's', item: 'i', surface: 'series' }, 'windows', 'd', -5).seconds, 0);
for (const b of sent) assert.deepStrictEqual(Object.keys(b).sort(), ['action', 'device', 'item', 'platform', 'seconds', 'session', 'surface'], 'geen account-id, e-mail of user agent');

// MARK: watermerk
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 0.01, (m || '') + ' ' + a + ' != ' + b);
let w = X.watermarkBox(1600, 900, 1600, 900);
near(w.width, 240, 'breedte 15%'); near(w.left, 1600 - 240 - 48, 'rechts: marge 3% van de breedte'); near(w.top, 48, 'boven: marge 3% van de breedte');
near(w.height, 240 / X.LOGO_RATIO, 'hoogte volgens het logo');
// 16:9-video in een brede speler (zwarte balken links en rechts)
w = X.watermarkBox(2000, 900, 1600, 900);
near(w.width, 240, 'breedte van het videovlak, niet van de speler'); near(w.left, 200 + 1600 - 240 - 48, 'rechts op het videovlak'); near(w.top, 48);
// brede film in een hoge speler (balken boven en onder)
w = X.watermarkBox(800, 1000, 2000, 1000);
near(w.width, 800 * 0.15); near(w.top, (1000 - 400) / 2 + 800 * 0.03, 'onder de bovenbalk'); near(w.left, 800 - 120 - 24);
// videomaat nog onbekend: de hele speler
w = X.watermarkBox(1000, 500, 0, 0); near(w.width, 150); near(w.left, 1000 - 150 - 30); near(w.top, 30);
w = X.watermarkBox(0, 0, 0, 0); assert.ok(w.width === 0 && isFinite(w.left) && isFinite(w.top), 'nul-speler geeft geen NaN');
assert.deepStrictEqual(X.WATERMARK, { widthFrac: 0.15, marginFrac: 0.03, opacity: 0.58 });

// MARK: categoriekeuze van de tv-gids
const lab = { fav: 'Favorieten', recent: 'Recent', all: 'Alle zenders', catchup: 'Terugkijken', bingrtv: 'BingrTV' };
let e = G.categoryEntries({ labels: lab, catchup: true, bingrtv: true, groups: ['Sport'] });
assert.deepStrictEqual(e.map((x) => x.key), ['*', '@catchup', '@bingrtv', 'Sport'], 'BingrTV na Terugkijken, vóór de groepen');
assert.strictEqual(e[2].logo, true); assert.strictEqual(e[2].label, 'BingrTV');
e = G.categoryEntries({ labels: lab, groups: ['Sport'] });
assert.ok(!e.some((x) => x.key === '@bingrtv'), 'zonder BingrTV (uit, kinderprofiel, geen server) geen categorie');
assert.strictEqual(G.categoryEntries({ labels: {}, bingrtv: true }).filter((x) => x.key === '@bingrtv')[0].label, 'BingrTV');

// MARK: speler: BingrTV-links gaan direct, nooit via de proxy
{
  const src = fs.readFileSync(path.join(WEB, 'player.js'), 'utf8');
  assert.ok(/B\.b226\.isTVUrl\(url\)\) return \{ steps: \[\{ how: 'direct', url: url \}\] \}/.test(src), 'basePlan: BingrTV direct');
  const lib = fs.readFileSync(path.join(WEB, 'library.js'), 'utf8');
  assert.ok(/B\.b226ui\.freshURL\(btv\.id, item\.streamURL\)/.test(lib), 'resolveURL: verse link uit de lijst');
}

// MARK: poster (Series) en cover (Live TV)
{
  const withP = X.normalizeItem(raw('p', { poster: 'https://bingrtv.bingr.online/play.php?f=p.jpg&e=1&s=z' }));
  assert.strictEqual(X.series(withP, false).poster, withP.poster, 'Series: poster');
  assert.strictEqual(X.channel(withP, false).logo, X.CHANNEL_LOGO, 'Live TV: zwart vlak met logo, niet de cover');
  const noP = X.normalizeItem(raw('q'));
  assert.strictEqual(noP.poster, null); assert.strictEqual(X.series(noP, false).poster, noP.cover, 'zonder poster de cover');
  assert.strictEqual(X.normalizeItem(raw('r', { poster: 'http://x/p.jpg' })).poster, null, 'alleen https');
}
// MARK: leeftijdslimiet / strikt filter
assert.ok(!X.allowed({ servers: 1, strict: true, enabled: true }), 'strikt profiel (kids of limiet <= 12) ziet BingrTV niet');
assert.ok(X.allowed({ servers: 1, strict: false, enabled: true }));
// MARK: voortgang en gezien in het profiel (build 229; zelfde regels als de lokale opslag van 226-228)
// helper: wat UI.saveProgress doet, op de staat {p, seen} zoals X.stateFromProfile die uit het profiel haalt
function applyProgress(st, id, pos, dur, at) {
  const a = X.progressAction(pos, dur);
  if (a === 'saved') st.p[id] = { pos, dur, at };
  else if (a === 'seen') { delete st.p[id]; st.seen[id] = at; }
  return a;
}
{
  const st = X.localEmpty();
  assert.strictEqual(X.progressAction(30, 50), 'skip', 'video < 60 s: niets bewaren');
  assert.strictEqual(X.progressAction(1, 1000), 'skip', '< 2%: niets bewaren');
  assert.strictEqual(X.progressAction(300, 1000), 'saved');
  assert.strictEqual(X.progressAction(950, 1000), 'seen', '>= 95% is gezien');
  applyProgress(st, 'a', 300, 1000, 5);
  assert.strictEqual(X.resumeAt(st, 'a'), 300); assert.strictEqual(X.resumeAt(st, 'zz'), 0);
  applyProgress(st, 'a', 960, 1000, 11);
  assert.strictEqual(X.resumeAt(st, 'a'), 0); assert.ok(st.seen.a);
  // ongeldige opslag (oude lokale opslag) wordt veilig genormaliseerd
  assert.deepStrictEqual(X.localNormalize('rommel'), X.localEmpty()); assert.deepStrictEqual(X.localNormalize({ p: { x: { pos: 'a', dur: 5 } } }).p, {});
  assert.strictEqual(X.LOCAL_KEY, 'bingrtv.local.v1');
  assert.ok(X.localIsEmpty(null) && X.localIsEmpty({ v: 1 }) && !X.localIsEmpty({ list: { a: 1 } }));
}
// MARK: build 229: sleutels in het profiel
{
  const id = '0a1b2c3d-0000-4000-8000-000000000001';
  assert.strictEqual(X.listKey(id), 'bingrtv|bingrtv:' + id, 'myList en watched: bingrtv|bingrtv:<uuid>');
  assert.strictEqual(X.watchedKey(id), X.listKey(id)); assert.strictEqual(X.progressKey(id), 'bingrtv:' + id);
  assert.strictEqual(X.PLAYLIST, 'bingrtv'); assert.strictEqual(X.MIGRATED_KEY, 'bingrtv.migrated229');
  assert.ok(X.isKey('bingrtv|bingrtv:x') && X.isKey('BINGRTV|bingrtv:x') && !X.isKey('abc|bingrtv:x') && !X.isKey('bingrtv') && !X.isKey(null), 'BingrTV-sleutels herkennen (hoofdletterongevoelig)');
  assert.ok(X.isServerId('bingrtv') && X.isServerId('BingrTV') && !X.isServerId('9f2c') && !X.isServerId(''), 'bingrtv is geen echte server');
  assert.strictEqual(X.idOfKey(X.listKey(id)), id); assert.strictEqual(X.idOfKey('srv|123'), null); assert.strictEqual(X.idOfKey('bingrtv|abc'), null); assert.strictEqual(X.idOfKey('bingrtv|bingrtv:'), null);
  assert.strictEqual(X.idOfProgressKey('bingrtv:' + id), id); assert.strictEqual(X.idOfProgressKey('ep:1'), null);
}
// MARK: build 227: vastpinnen en mengen
{
  const c0 = { id: 'btv:1' }, a = { id: 'x' }, b = { id: 'y' };
  assert.deepStrictEqual(X.pinFirst(c0, [a, b]).map((c) => c.id), ['btv:1', 'x', 'y'], 'eerste BingrTV-zender bovenaan');
  assert.deepStrictEqual(X.pinFirst(c0, [a, { id: 'btv:1' }, b]).map((c) => c.id), ['btv:1', 'x', 'y'], 'nooit dubbel');
  assert.deepStrictEqual(X.pinFirst(c0, []).map((c) => c.id), ['btv:1'], 'ook in een lege categorie');
  // build 230: alle video's in de gids, oud naar nieuw
  const gi = (id, sort) => ({ id, sort });
  assert.deepStrictEqual(X.guideOrder([gi('n3', 100), gi('n2', 100), gi('n1', 100)]).map((c) => c.id), ['n1', 'n2', 'n3'], 'gelijke sort: omgekeerde serverlijst');
  assert.deepStrictEqual(X.guideOrder([gi('n3', 100), gi('n2', 5), gi('n1', 100)]).map((c) => c.id), ['n2', 'n1', 'n3'], 'eigen sort gaat voor');
  assert.deepStrictEqual(X.guideOrder([]), [], 'leeg');
  assert.deepStrictEqual(X.pinAll([{ id: 'btv:1' }, { id: 'btv:2' }], [a, { id: 'btv:2' }, b]).map((c) => c.id), ['btv:1', 'btv:2', 'x', 'y'], 'alle BingrTV-zenders bovenaan, nooit dubbel');
  assert.deepStrictEqual(X.pinAll([], [a, b]).map((c) => c.id), ['x', 'y'], 'geen zenders: lijst ongemoeid');
  // build 231: nagebootste tijdlijn
  const ord = [gi('a', 1), gi('b', 2), gi('c', 3), gi('d', 4)];
  const at = new Date(2026, 11, 9, 13, 0).getTime();
  const sl = X.daySlots(ord, at, 0);
  assert.strictEqual(sl.length, 4, 'één blok per video');
  assert.strictEqual(sl[0].start, new Date(2026, 11, 9).getTime(), 'begint op lokaal middernacht');
  assert.strictEqual(sl[1].start - sl[0].start, 6 * 3600000, '1440/4 minuten per blok');
  assert.strictEqual(sl[3].end, new Date(2026, 11, 10).getTime(), 'laatste blok tot de volgende dag');
  assert.ok(sl.every((x, i) => i === 0 || x.start === sl[i - 1].end), 'aaneengesloten');
  assert.strictEqual(X.nowItem(ord, at).id, 'c', '13:00 valt in het derde blok (12:00-18:00)');
  assert.strictEqual(X.nowItem([], at), null, 'leeg');
  const gp = X.guidePrograms(ord, 'btv:guide', at);
  assert.strictEqual(gp.length, 12, 'gisteren, vandaag en morgen');
  assert.strictEqual(gp[4].title, ord[0].title, 'oud naar nieuw');
  assert.strictEqual(gp[0].channelID, 'btv:guide');
  assert.strictEqual(X.daySlots([gi('z', 1)], at, 0).length, 1, 'één video vult de dag');
  const ina = [a, b], out = X.pinFirst(c0, ina); assert.strictEqual(ina.length, 2, 'de lijst zelf blijft ongemoeid'); assert.notStrictEqual(out, ina);
  assert.strictEqual(X.pinFirst(null, ina), ina, 'zonder BingrTV niets veranderen');
  const k = (id, at) => ({ id, _at: at });
  const m = X.mergeByTime([k('n1', 50), k('n2', 10), k('new', 0)], [k('t1', 40), k('t2', 60)]);
  assert.deepStrictEqual(m.map((c) => c.id), ['t2', 'n1', 't1', 'n2', 'new'], 'gemengd op laatst bekeken; kaarten zonder tijd achteraan');
  assert.deepStrictEqual(X.mergeByTime([k('a', 5)], [k('b', 5)]).map((c) => c.id), ['a', 'b'], 'gelijke tijd: gewone kaart eerst');
  assert.deepStrictEqual(X.mergeByTime(null, [k('b', 1)]).map((c) => c.id), ['b']);
  const src = fs.readFileSync(path.join(WEB, 'player.js'), 'utf8');
  assert.ok(/B\.b226ui\.zapList\(item, ctx\.channels\)/.test(src), 'speler: zaplijst zonder dubbele BingrTV-zender');
}
// MARK: build 227: delen
{
  assert.strictEqual(X.shareURL('0b6c7c1e-1111-4222-8333-444455556666'), 'https://bingr.online/titel/?btv=0b6c7c1e-1111-4222-8333-444455556666');
  assert.strictEqual(X.shareURL('a b&c'), 'https://bingr.online/titel/?btv=a%20b%26c', 'id wordt veilig gecodeerd');
  const d = X.shareData({ id: 'u1', title: 'Noorse Kerst Lodge' }, (t) => 'Serietip: ' + t);
  assert.deepStrictEqual(d, { title: 'Noorse Kerst Lodge', text: 'Serietip: Noorse Kerst Lodge', url: 'https://bingr.online/titel/?btv=u1' });
  assert.strictEqual(X.shareData(null), null); assert.strictEqual(X.shareData({ id: 'x' }), null);
  const ui = fs.readFileSync(path.join(WEB, 'build226ui.js'), 'utf8');
  assert.ok(/B\.titleLink\.sharePayload\(d\)/.test(ui) && /R\.go\('\/home', true\)/.test(ui), 'deelknop en stil naar Home bij onbekend item');
}
{
  const css = fs.readFileSync(path.join(WEB, '..', 'css', 'web.css'), 'utf8');
  ['row', 'chip', 'lv', 'pop'].forEach((n) => assert.ok(new RegExp('\\.btv-l-' + n + ' \\{ height: 1\\.04em').test(css), 'logo ' + n + ' even hoog als de tekst (cap-height)'));
}
// MARK: build 228: series met afleveringen, plaatsing Live TV / Series
{
  const U = 'https://bingrtv.bingr.online/play.php?f=x&e=1&s=a';
  const v2 = (id, o) => Object.assign({ id, title: 'Video ' + id, description: 'Uitleg ' + id, cover: U + id, poster: null, video: U + 'v' + id, videoHd: null, sort: 10,
    live: true, inSeries: true, seriesId: null, season: 1, episode: 1 }, o || {});
  assert.deepStrictEqual(X.listBody(), { action: 'list', v: 2 }, 'lijst met v:2');
  // nieuw antwoord
  const json = { ok: true, ttl: 3600, series: [
    { id: 'S1', title: 'Kerst', description: 'Serie', cover: U + 's1', poster: U + 'p1', sort: 20 },
    { id: 'S2', title: 'Leeg', description: '', cover: U + 's2', poster: null, sort: 5 },
    { id: 'S3', title: 'Alleen live', description: '', cover: U + 's3', poster: null, sort: 1 },
    { id: 'S1', title: 'dubbel', cover: U }, { title: 'zonder id' }, null ],
  items: [
    v2('e3', { seriesId: 'S1', season: 2, episode: 1, sort: 30 }),
    v2('e2', { seriesId: 'S1', season: 1, episode: 2, sort: 10 }),
    v2('e1', { seriesId: 'S1', season: 1, episode: 1, sort: 10, live: false }),
    v2('x', { seriesId: 'S3', inSeries: false, season: 1, episode: 1 }),                // serie verborgen: alleen Live TV
    v2('loose', { sort: 15 }),                                                          // losse video: serie met één aflevering + zender
    v2('liveonly', { inSeries: false, sort: 99 }),
    v2('weeskind', { seriesId: 'ONBEKEND', inSeries: true, live: false }) ] };
  const list = X.parseList(json, 0), model = X.model(list);
  assert.ok(list.v2 && list.series.length === 3, 'dubbele en ongeldige series weg');
  assert.deepStrictEqual(model.channels.map((c) => c.id), ['e3', 'e2', 'x', 'loose', 'liveonly'], 'zenders = items met live, volgorde van de server');
  assert.deepStrictEqual(model.series.map((s) => s.id), ['loose', 'S1'], 'series op sort: losse video (15) voor serie (20); lege serie en verborgen serie niet');
  const s1 = model.seriesById.S1;
  assert.deepStrictEqual(s1.episodes.map((e) => e.id), ['e1', 'e2', 'e3'], 'afleveringen per seizoen op aflevering');
  assert.deepStrictEqual(X.seasons(s1).map((x) => [x.season, x.episodes.map((e) => e.id)]), [[1, ['e1', 'e2']], [2, ['e3']]]);
  assert.ok(model.seriesById.loose.loose && model.seriesById.loose.episodes.length === 1, 'losse video = serie met één aflevering');
  assert.ok(!model.seriesById.S2 && !model.seriesById.S3 && !model.seriesById.liveonly && !model.seriesById.weeskind, 'geen serie zonder zichtbare aflevering of voor live-only');
  // oud antwoord (zonder series): elk item is een losse serie én een zender
  const old = X.model(X.parseList({ ok: true, items: [raw('a'), raw('b')] }, 0));
  assert.ok(!X.parseList({ ok: true, items: [] }, 0).v2);
  assert.deepStrictEqual(old.channels.map((c) => c.id), ['a', 'b']); assert.deepStrictEqual(old.series.map((c) => c.id), ['a', 'b']);
  assert.ok(old.series.every((s) => s.loose && s.episodes[0].season === 1 && s.episodes[0].episode === 1));
  // zichtbaarheid per plek
  assert.strictEqual(X.model(X.parseList({ ok: true, series: [], items: [v2('l1', { inSeries: false })] }, 0)).series.length, 0, 'alleen zenders: geen Series/Home');
  const onlySeries = X.model(X.parseList({ ok: true, series: [], items: [v2('s1', { live: false })] }, 0));
  assert.ok(onlySeries.channels.length === 0 && onlySeries.series.length === 1, 'alleen series: geen Live TV');
  // oplossen van deeplink/deellink
  assert.strictEqual(X.resolve(model, 'S1').id, 'S1', 'serie-uuid');
  assert.strictEqual(X.resolve(model, 'e2').id, 'S1', 'afleveringsvideo opent zijn serie');
  assert.strictEqual(X.resolve(model, 'loose').id, 'loose', 'losse video');
  ['liveonly', 'x', 'S3', 'onbekend', '', null, undefined, 'weeskind'].forEach((k) => assert.strictEqual(X.resolve(model, k), null, 'stil naar Home: ' + k));
  assert.strictEqual(X.resolve(null, 'S1'), null);
  // serie en afleveringen in UI-vorm
  const ser = X.seriesOf(s1, false, (se, ep) => X.episodeLabel(se, ep, (k, a, b) => k.replace('%d', a).replace('%d', b)));
  assert.strictEqual(ser.id, 'btv:S1'); assert.strictEqual(ser.title, 'Kerst'); assert.strictEqual(ser.poster, U + 'p1', 'poster van de serie');
  assert.strictEqual(ser.plot, 'Serie');
  assert.deepStrictEqual(ser.episodes.map((e) => [e.id, e.season, e.number, e.title, e.still]), [['btv:e1', 1, 1, 'Video e1', U + 'e1'], ['btv:e2', 1, 2, 'Video e2', U + 'e2'], ['btv:e3', 2, 1, 'Video e3', U + 'e3']]);
  assert.strictEqual(ser.episodes[1].description, 'Uitleg e2'); assert.strictEqual(ser.episodes[1].streamURL, U + 've2', 'eigen stream');
  const e2 = ser.episodes[1]._item;
  assert.strictEqual(e2.type, 'episode'); assert.strictEqual(e2.title, 'Kerst'); assert.strictEqual(e2.subtitle, 'S1 E2 · Video e2');
  assert.strictEqual(e2.season, 1); assert.strictEqual(e2.episode, 2); assert.strictEqual(e2.artwork, U + 'p1');
  assert.deepStrictEqual(e2._btv, { id: 'e2', surface: 'series' }, 'events per aflevering (video-uuid), surface series');
  const ls = X.seriesOf(model.seriesById.loose, false, () => 'Aflevering 1');
  assert.strictEqual(ls.id, 'btv:loose'); assert.strictEqual(ls.poster, U + 'loose', 'losse video: poster ?? cover');
  assert.strictEqual(ls.episodes[0]._item.subtitle, 'S1:E1 · Aflevering 1', 'losse video blijft "Aflevering 1"');
  assert.strictEqual(X.episodeLabel(1, 2, (k, a, b) => k + a + b), 'Season %d · Episode %d12');
  assert.strictEqual(X.shortLabel(2, 5), 'S2 E5');
  // voortgang per aflevering, Verder kijken per serie (nu uit het profiel), Mijn lijst per serie
  const st = X.localEmpty();
  applyProgress(st, 'e1', 100, 1000, 1000);
  applyProgress(st, 'e2', 300, 1000, 2000);
  applyProgress(st, 'loose', 50, 600, 1500);
  applyProgress(st, 'liveonly', 50, 600, 3000);
  assert.ok(X.resumeAt(st, 'e1') === 100 && X.resumeAt(st, 'e2') === 300, 'hervatten per aflevering');
  const ce = X.continueEntries(st, model, 20);
  assert.deepStrictEqual(ce.map((c) => [c.series.id, c.item.id]), [['S1', 'e2'], ['loose', 'loose']], 'één kaart per serie: laatst bekeken aflevering; live-only telt niet');
  assert.ok(Math.abs(ce[0].fraction - 0.3) < 1e-9);
  assert.strictEqual(X.pickEpisode(st, s1).id, 'e2', 'afspelen = laatst bekeken onafgemaakte');
  applyProgress(st, 'e2', 990, 1000, 4000);   // gezien
  applyProgress(st, 'e1', 990, 1000, 4100);
  assert.strictEqual(X.pickEpisode(st, s1).id, 'e3', 'daarna de eerste ongeziene');
  applyProgress(st, 'e3', 990, 1000, 4200);
  assert.strictEqual(X.pickEpisode(st, s1).id, 'e1', 'alles gezien: opnieuw vanaf het begin');
  assert.strictEqual(X.pickEpisode(X.localEmpty(), s1).id, 'e1');
  assert.strictEqual(X.pickEpisode(st, { episodes: [] }), null);
  // Mijn lijst uit het profiel: serie-uuid of video-uuid (losse video), nieuwste eerst; onbekende of verborgen serie wordt niet getoond
  const entries = [{ key: X.listKey('S1'), at: 10 }, { key: X.listKey('loose'), at: 20 }, { key: X.listKey('weg'), at: 30 }, { key: 'srv|123', at: 40 }, { key: X.listKey('S1'), at: 5 }];
  assert.deepStrictEqual(X.listEntries(entries, model).map((e) => [e.series.id, e.at]), [['loose', 20], ['S1', 10]], 'Mijn lijst per serie, laatst toegevoegd eerst, zonder dubbele; sleutel van een weggevallen serie wordt niet getoond');
  assert.deepStrictEqual(X.listEntries(entries, null), [], 'zonder lijst van BingrTV niets tonen (sleutels blijven in het profiel)');
  // mengen met gewone Mijn lijst-tegels op tijd
  const tiles = [{ id: 'a', at: 50 }, { id: 'b', at: 15 }, { id: 'c', at: 1 }, { id: 'u', at: -1 }];
  const mixed = X.mergeList(tiles, (t) => t.at, [{ id: 'S1', _at: 10 }, { id: 'loose', _at: 20 }, { id: 'new', _at: 99 }]);
  assert.deepStrictEqual(mixed.map((t) => t.id), ['new', 'a', 'loose', 'b', 'S1', 'c', 'u'], 'BingrTV-series staan op tijd tussen de gewone tegels');
  assert.deepStrictEqual(X.mergeList([{ id: 'a', at: 1 }], (t) => t.at, [{ id: 'S1', _at: 0 }]).map((t) => t.id), ['a', 'S1']);
  // voortgangsitem voor het profiel
  const e = X.progressEntry(model.byId.e2, model.seriesById.S1, 300, 1000, 2000);
  assert.deepStrictEqual(e, { position: 300, fraction: 0.3, title: 'Kerst S1 E2', playlistID: 'bingrtv', show: 'S1', season: 1, episode: 2, updated: 2000 });
  const el = X.progressEntry(model.byId.loose, model.seriesById.loose, 50, 600);
  assert.strictEqual(el.show, 'loose'); assert.strictEqual(el.title, model.byId.loose.title, 'losse video: eigen titel'); assert.ok(!('updated' in el));
  // staat uit het profiel (D.progressList + watched)
  const fromProf = X.stateFromProfile([
    { key: 'bingrtv:e2', e: { position: 300, fraction: 0.3, updated: 2000, playlistID: 'bingrtv' } },
    { key: 'bingrtv:e1', e: { position: 100, fraction: 0.1, updated: 1000, playlistID: 'BingrTV' } },
    { key: 'm1', e: { position: 50, fraction: 0.5, updated: 3000, playlistID: 'srv1' } },
    { key: 'bingrtv:zz', e: { position: 5, fraction: 0.5, updated: 3000, playlistID: 'srv1' } }
  ], ['e1', 'e2', 'e3'], (id) => id === 'e3');
  assert.deepStrictEqual(Object.keys(fromProf.p).sort(), ['e1', 'e2'], 'alleen playlistID bingrtv');
  assert.ok(Math.abs(fromProf.p.e2.dur - 1000) < 1e-6 && fromProf.p.e2.pos === 300 && fromProf.p.e2.at === 2000);
  assert.ok(fromProf.seen.e3 && !fromProf.seen.e1);
  assert.deepStrictEqual(X.continueEntries(fromProf, model, 20).map((c) => c.item.id), ['e2'], 'Verder kijken uit het profiel; gezien telt niet');
  // eenmalige migratie van de lokale opslag
  const oldLocal = { v: 1, p: { e1: { pos: 100, dur: 1000, at: 1000 }, e2: { pos: 300, dur: 1000, at: 2000 }, liveonly: { pos: 50, dur: 600, at: 3000 }, e3: { pos: 10, dur: 1000, at: 9 } }, seen: { e3: 7 }, list: { S1: 11, weg: 12, loose: 0 } };
  const plan = X.migrationPlan(oldLocal, model, 5000);
  assert.deepStrictEqual(plan.list.map((x) => x.id + ':' + x.at).sort(), ['S1:11', 'loose:5000', 'weg:12'], 'lijst gaat altijd mee (tijd uit lokaal, anders nu)');
  assert.deepStrictEqual(plan.seen, [{ id: 'e3', at: 7 }]);
  assert.deepStrictEqual(plan.progress.map((x) => x.key).sort(), ['bingrtv:e1', 'bingrtv:e2'], 'voortgang alleen van afleveringen in een serie en niet als gezien');
  assert.strictEqual(plan.progress.find((x) => x.key === 'bingrtv:e2').e.updated, 2000, 'tijd uit de lokale opslag');
  assert.deepStrictEqual(X.migrationPlan(null, model, 1), { list: [], progress: [], seen: [] });
  assert.deepStrictEqual(X.migrationPlan(oldLocal, null, 1).progress, [], 'zonder lijst van BingrTV geen voortgang (titel onbekend)');
  // een serie met poster null valt terug op de cover
  assert.strictEqual(X.seriesOf(X.model(X.parseList({ ok: true, series: [{ id: 'Z', title: 'Z', cover: U + 'z' }], items: [v2('z1', { seriesId: 'Z' })] }, 0)).seriesById.Z, false).poster, U + 'z');
  // bronnen: speler en schermen gebruiken de nieuwe regels
  const pl = fs.readFileSync(path.join(WEB, 'player.js'), 'utf8'), ui = fs.readFileSync(path.join(WEB, 'build226ui.js'), 'utf8');
  assert.ok(/ep\._item && ep\._btv/.test(pl), 'speler: BingrTV-aflevering behoudt _btv bij volgende aflevering');
  assert.ok(/X\.listBody\(\)/.test(ui) && /UI\.playEpisode/.test(ui) && !/UI\.playSeries/.test(ui), 'v:2 en afleveringen');
  // build 229: geen aparte lijst of lokale opslag meer; alles via het profiel; prune gooit geen sleutels weg
  assert.ok(!/UI\.listSeries|X\.prune|loadLocal|saveLocal/.test(ui), 'geen eigen BingrTV-lijst of lokale opslag meer');
  assert.ok(!/X\.listSeries|X\.toggleList|X\.prune|X\.listItems/.test(fs.readFileSync(path.join(WEB, 'build226.js'), 'utf8')), 'pure logica zonder eigen lijst');
  assert.ok(/D\.toggleSet\('myList', X\.listKey/.test(ui) && /D\.setWatched\(X\.watchedKey/.test(ui) && /D\.setProgress\(X\.progressKey/.test(ui), 'Mijn lijst, gezien en voortgang naar het profiel');
}
console.log('build226_test: ok');
