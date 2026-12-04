'use strict';
// Build 208: bezette stream = automatisch een andere server (web/js/build208.js). Pure logica (bezet?, volgende server, zoeken op
// volgorde, melding en banner) en de koppeling aan B.player.open met nepservers: een lopende stream wordt nooit afgebroken als er
// niets vrij is. Draaien: node tools/test/build208_test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const WEB = path.join(__dirname, '../../web/js');
const ls = new Map();
global.window = globalThis;
globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k), key: (i) => [...ls.keys()][i], get length() { return ls.size; } };
globalThis.document = { readyState: 'complete', hidden: false, visibilityState: 'visible', documentElement: { getAttribute: () => null, dir: 'ltr' }, addEventListener: () => {}, createElement: () => ({}), querySelector: () => null };
globalThis.addEventListener = () => {};
globalThis.setInterval = () => 0;
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'node', language: 'nl-NL', onLine: true }, configurable: true });
const load = (f) => (0, eval)(fs.readFileSync(path.join(WEB, f), 'utf8'));
load('core.js');
const B = globalThis.B;
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const tick = () => new Promise((r) => setTimeout(r, 5));

// vertalingen: nl uit strings-b208.js
load('strings-b208.js');
B.lang = 'nl';
load('build208.js');
const X = B.b208;

(async () => {
  // MARK: bezet herkennen
  eq(X.isBusy({ max: 1, active: 1 }, false), true, 'max 1, 1 actief = bezet');
  eq(X.isBusy({ max: 2, active: 1 }, false), false, 'nog een vrije verbinding');
  eq(X.isBusy({ max: 2, active: 2 }, false), true);
  eq(X.isBusy({ max: 2, active: 3 }, false), true, 'meer actief dan max (achterlopende teller) = bezet');
  eq(X.isBusy({ max: 0, active: 5 }, false), false, 'max 0 = geen limiet bekend');
  eq(X.isBusy(null, false), false, 'onbekend = niet bezet');
  eq(X.isBusy({ max: 1, active: 1 }, true), false, 'eigen stream op dezelfde provider wordt vervangen: vrij');
  eq(X.isBusy({ max: 2, active: 2 }, true), false, 'eigen + een ander apparaat, max 2: vervangen = vrij');
  eq(X.isBusy({ max: 1, active: 2 }, true), true, 'andere verbinding staat er nog bij: bezet');
  eq(X.isBusy({ max: '1', active: '1' }, false), true, 'tekst uit user_info');

  eq(X.isBusy({ max: 1, active: 1 }, 1), false, 'getal 1 = eigen stream');
  eq(X.isBusy({ max: 1, active: 2 }, 2), false, 'eigen stream plus een net gestopte: beide tellen niet mee');
  eq(X.isBusy({ max: 1, active: 2 }, 1), true);
  // eigen verbindingen: huidige stream (ook pauze/laden) + net gestopt of vervangen binnen 60 s
  const now0 = 1000000;
  eq(X.ownCount(true, undefined, now0), 1, 'huidige stream');
  eq(X.ownCount(false, now0 - 5000, now0), 1, 'net gestopt telt niet mee');
  eq(X.ownCount(true, now0 - 5000, now0), 2, 'vervangen: nieuwe en net vervangen stream');
  eq(X.ownCount(false, now0 - 61000, now0), 0, 'na 60 s weer meetellen');
  eq(X.ownCount(false, now0 - 59000, now0), 1);

  // MARK: volgende server
  const srv = [{ id: 'a', key: 'ka', name: 'A' }, { id: 'b', key: 'kb', name: 'B' }, { id: 'c', name: 'C' }];
  eq(X.nextServer(srv, {}).id, 'a');
  eq(X.nextServer(srv, { ka: true }).id, 'b');
  eq(X.nextServer(srv, { ka: true, kb: true }).id, 'c', 'zonder key geldt het id');
  eq(X.nextServer(srv, { ka: true, kb: true, c: true }), null);
  eq(X.nextServer([], null), null);

  // MARK: zoeken op volgorde
  const mk = (conns, have, own) => ({
    servers: srv, knownBusy: { ka: true },
    candidate: (s) => Promise.resolve(have[s.id] ? { id: s.id } : null),
    status: (s) => Promise.resolve(conns[s.id] || null),
    own: (s) => !!(own && own[s.id])
  });
  let r = await X.run(mk({ b: { max: 1, active: 0 } }, { b: 1, c: 1 }));
  eq(r.found.server.id, 'b', 'eerste vrije server');
  eq(r.rows, [{ id: 'a', name: 'A', state: 'busy' }], 'oorspronkelijke server staat als bezet in de lijst');
  r = await X.run(mk({ b: { max: 1, active: 1 }, c: { max: 3, active: 1 } }, { b: 1, c: 1 }));
  eq(r.found.server.id, 'c', 'bezette server overgeslagen');
  eq(r.rows.map((x) => x.id + ':' + x.state), ['a:busy', 'b:busy']);
  r = await X.run(mk({ b: { max: 1, active: 1 } }, { b: 1 }));
  eq(r.found, null, 'alles bezet of niet beschikbaar');
  eq(r.rows.map((x) => x.id + ':' + x.state), ['a:busy', 'b:busy', 'c:unavailable']);
  r = await X.run(mk({}, {}));
  eq(r.rows.map((x) => x.state), ['busy', 'unavailable', 'unavailable'], 'titel staat nergens');
  r = await X.run(mk({ b: { max: 1, active: 1 } }, { b: 1 }, { b: true }));
  eq(r.found.server.id, 'b', 'eigen stream op server b: die verbinding komt vrij');
  // twee servers met hetzelfde provideraccount delen de limiet (zelfde key): tweede wordt zonder controle als bezet getoond
  let asked = [];
  r = await X.run({ servers: [{ id: 'a', key: 'k', name: 'A' }, { id: 'a2', key: 'k', name: 'A2' }, { id: 'z', key: 'kz', name: 'Z' }], knownBusy: { k: true },
    candidate: (s) => { asked.push(s.id); return Promise.resolve({}); }, status: () => Promise.resolve(null), own: () => false });
  eq(asked, ['z'], 'servers met dezelfde provider-sleutel worden overgeslagen');
  eq(r.found.server.id, 'z');
  // fouten: time-out bij de status = niet bezet (wel proberen); fout bij zoeken = niet beschikbaar
  r = await X.run({ servers: [{ id: 'x', name: 'X' }, { id: 'y', name: 'Y' }], candidate: (s) => (s.id === 'x' ? Promise.reject(new Error('boom')) : Promise.resolve({})),
    status: () => Promise.reject(new Error('timeout')) });
  eq(r.rows, [{ id: 'x', name: 'X', state: 'unavailable' }]); eq(r.found.server.id, 'y');

  // MARK: aantallen per server in de rijen en de melding
  r = await X.run({ servers: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], candidate: () => Promise.resolve({}), status: (s) => Promise.resolve(s.id === 'a' ? { max: 1, active: 1 } : { max: 2, active: 0 }), own: () => 0 });
  eq(r.rows, [{ id: 'a', name: 'A', state: 'busy', max: 1, active: 1 }], 'bezette rij met aantallen');
  eq(X.notice('T', false, [{ name: 'A', state: 'busy', max: 1, active: 1 }, { name: 'B', state: 'busy' }]).rows.map((x) => x.label), ['bezet 1/1', 'bezet'], 'label met aantallen, zonder bekend aantal alleen bezet');
  B.lang = 'en'; eq(X.notice('T', false, [{ name: 'A', state: 'busy', max: 2, active: 3 }]).rows[0].label, 'busy 3/2'); B.lang = 'nl';

  // MARK: melding en banner
  let m = X.notice('Test Film', true, [{ id: 'a', name: 'Server A', state: 'busy' }, { id: 'b', name: 'Server B', state: 'unavailable' }]);
  eq(m.title, 'Alle streams bezet');
  eq(m.text, 'Er is op geen van je servers een vrije stream voor Test Film. Wat je al kijkt, speelt gewoon door.');
  eq(m.rows, [{ name: 'Server A', state: 'busy', label: 'bezet' }, { name: 'Server B', state: 'unavailable', label: 'niet beschikbaar' }]);
  m = X.notice('Test Film', false, []);
  eq(m.text, 'Er is op geen van je servers een vrije stream voor Test Film. Probeer het later opnieuw.');
  eq(X.banner('Server A', 'Test Film', 'Server B'), 'Server A is bezet. Bingr speelt Test Film nu af via Server B.');
  B.lang = 'en';
  eq(X.banner('Server A', 'Test Film', 'Server B'), 'Server A is busy. Bingr is now playing Test Film via Server B.');
  eq(X.notice('X', true, []).title, 'All streams busy');
  B.lang = 'nl';

  // MARK: wie kijkt er (list_streams) onder de serverrijen
  const t0 = Date.now();
  const st = (o) => Object.assign({ profileName: 'Anne', deviceName: 'Woonkamer-TV', title: 'NPO 1', current: false, lastSeen: new Date(t0 - 10000) }, o);
  eq(X.watchLines([st({}), st({ current: true, profileName: 'Bas', title: 'Film' }), st({ deviceName: 'Oud', lastSeen: new Date(t0 - 100000) }), st({ deviceName: 'Zonder ping', lastSeen: null })], t0),
    ['Anne op Woonkamer-TV kijkt NPO 1', 'Bas op dit apparaat kijkt Film', 'Anne op Zonder ping kijkt NPO 1'], 'eigen apparaat = dit apparaat, ping ouder dan 90 s weg');
  eq(X.notice('T', false, [], undefined).watching, null, 'zonder list_streams geen extra regels');
  eq(X.notice('T', false, [], [st({})]).watching, ['Anne op Woonkamer-TV kijkt NPO 1']);
  eq(X.notice('T', false, [], []).watching, ['Geen ander apparaat van je account kijkt. De provider meldt toch dat de verbinding bezet is (het kan een ander account of een app van buiten Bingr zijn).'], 'lege lijst');
  eq(X.notice('T', false, [], [st({ lastSeen: new Date(t0 - 200000) })]).watching.length, 1, 'alles verouderd = lege-lijsttekst');
  B.lang = 'en';
  eq(X.watchLines([st({ current: true })], t0), ['Anne on this device is watching NPO 1']);
  eq(X.notice('T', false, [], []).watching, ['No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).']);
  B.lang = 'nl';

  // MARK: alle talen hebben alle teksten
  const keys = ['%@ on %@ is watching %@', 'this device', 'No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).', 'busy %@/%@', 'All streams busy', 'There is no free stream on any of your servers for %@. What you are already watching keeps playing.',
    'There is no free stream on any of your servers for %@. Try again later.', 'busy', 'not available', '%@ is busy. Bingr is now playing %@ via %@.'];
  for (const lg of ['ar', 'de', 'es', 'fr', 'it', 'nl', 'pl', 'pt', 'tr', 'zh-Hans']) {
    for (const k of keys) {
      const v = (globalThis.BINGR_STRINGS[lg] || {})[k];
      assert.ok(v && v !== k, lg + ': ' + k); n++;
      eq((v.match(/%@/g) || []).length, (k.match(/%@/g) || []).length, lg + ': aantal %@ in ' + k);
    }
  }

  // MARK: koppeling aan B.player.open (nepservers)
  const SA = { id: 'A', name: 'Server A', kind: 'Xtream Codes' }, SB = { id: 'B', name: 'Server B', kind: 'Xtream Codes' }, SC = { id: 'C', name: 'Server C', kind: 'Xtream Codes' };
  const conns = { A: { max: 1, active: 1 }, B: { max: 1, active: 1 }, C: { max: 2, active: 0 } };
  let freshCalls = 0;
  B.data = { sources: [SA, SB, SC], supportedKinds: ['Xtream Codes'] };
  B.lib = { source: SA, backupChannels: () => Promise.resolve([{ source: SB, name: 'NPO 1', url: 'u-b', channel: { id: 'b1', name: 'NPO 1', streamURL: 'u-b' } }, { source: SC, name: 'NPO 1', url: 'u-c', channel: { id: 'c1', name: 'NPO 1', streamURL: 'u-c' } }]), resolveBackup: (h) => Promise.resolve(h.url) };
  B.xs = { orderedSources: () => [SA, SB, SC], alternatives: () => [] };
  const toasts = [], modals = [];
  B.ui = { h: (tag, attrs, kids) => ({ tag, attrs, kids: Array.isArray(attrs) ? attrs : (kids || []) }), toast: (t) => toasts.push(t), modal: (o) => { modals.push(o); return { layer: null }; } };
  const cache = {};
  const keyOf = (s) => 'srv-' + s.id;
  B.providers = { providerLimit: {
    keyOf, peek: (s, ttl) => (cache[s.id] === undefined ? undefined : cache[s.id]),
    status: (s) => { freshCalls++; cache[s.id] = conns[s.id] || null; return Promise.resolve(cache[s.id]); } } };
  const opened = [];
  let playingNow = true, curItem = null;
  B.player = { current: null, channelItem: (c) => ({ type: 'live', id: c.id, title: c.name, streamURL: c.streamURL, channel: c, _src: c._src || null }),
    open: function (item, ctx) { opened.push({ item, ctx }); return { ok: 1 }; } };
  B.player.current = { playing: () => playingNow, item: () => curItem };
  B.chanName = (x) => x; B.showName = (x) => x;
  load('build208.js');
  B.b208.RECHECK_MS = 1;
  const itemA = { type: 'live', id: 'a1', title: 'NPO 1', streamURL: 'u-a', channel: { id: 'a1', name: 'NPO 1', epgID: 'npo1', _src: null }, _src: SA };

  // 1. server A bezet, B bezet, C vrij: C afspelen, banner, speler van A (huidige) niet eerst gesloten
  curItem = { type: 'live', _src: SC };   // er speelt iets op server C (andere provider) -> telt daar als eigen stream
  B.player.open(itemA, {});
  await tick(); await tick(); await tick(); await tick(); await tick();
  eq(opened.length, 1, 'precies een open');
  eq(opened[0].item._src.id, 'C', 'omgeleid naar server C');
  eq(opened[0].ctx.b208Checked, true);
  eq(toasts, ['Server A is bezet. Bingr speelt NPO 1 nu af via Server C.']);
  eq(modals.length, 0);

  // 2. alles bezet: niets openen (de lopende stream blijft), melding met drie rijen
  opened.length = 0; toasts.length = 0;
  Object.keys(cache).forEach((k) => delete cache[k]);
  conns.C = { max: 1, active: 1 };
  curItem = { type: 'live', _src: { id: 'Z' } };   // speelt op een andere, onbekende provider
  B.player.open(itemA, {});
  await tick(); await tick(); await tick(); await tick(); await tick();
  eq(opened.length, 0, 'bij alles bezet wordt B.player.open (en dus het afbreken van de lopende speler) niet aangeroepen');
  eq(toasts.length, 0);
  eq(modals.length, 1);
  eq(modals[0].title, 'Alle streams bezet');
  eq(modals[0].text.indexOf('speelt gewoon door') > 0, true, 'er speelt iets: tekst "speelt gewoon door"');
  eq(modals[0].buttons.map((b) => b.label), ['Try again', 'Close'].map((k) => B.L(k)));
  // Opnieuw proberen: nu is C vrij
  conns.C = { max: 2, active: 0 }; Object.keys(cache).forEach((k) => delete cache[k]);
  modals[0].buttons[0].fn();
  await tick(); await tick(); await tick(); await tick(); await tick();
  eq(opened.length, 1); eq(opened[0].item._src.id, 'C', 'opnieuw proberen vindt nu server C');

  // 3. niets speelt: andere tekst
  opened.length = 0; modals.length = 0;
  conns.C = { max: 1, active: 1 }; Object.keys(cache).forEach((k) => delete cache[k]);
  playingNow = false;
  B.player.open(itemA, {});
  await tick(); await tick(); await tick(); await tick(); await tick();
  eq(modals.length, 1); eq(modals[0].text.indexOf('Probeer het later opnieuw') > 0, true);
  playingNow = true;

  // 4. server A vrij (of onbekend): gewoon openen, zonder omleiding
  opened.length = 0; modals.length = 0; toasts.length = 0;
  conns.A = { max: 2, active: 1 }; Object.keys(cache).forEach((k) => delete cache[k]);
  const r4 = B.player.open(itemA, {});
  await tick();
  eq(opened.length, 1); eq(opened[0].item, itemA); eq(toasts.length, 0);
  // 5. eigen stream op dezelfde provider (zappen op server A met max 1): niet bezet, gewoon vervangen
  opened.length = 0; conns.A = { max: 1, active: 1 }; Object.keys(cache).forEach((k) => delete cache[k]);
  curItem = { type: 'live', _src: SA };
  B.player.open(itemA, {});
  await tick(); await tick();
  eq(opened.length, 1); eq(opened[0].item, itemA, 'zappen binnen dezelfde provider werkt gewoon');
  // 6. bewaarde stand (peek) wordt gebruikt zonder nieuwe aanvraag
  opened.length = 0; freshCalls = 0; cache.A = { max: 5, active: 0 };
  B.player.open(itemA, {});
  eq(opened.length, 1, 'vers bewaard: meteen synchroon openen'); eq(freshCalls, 0);
  // 7. al gecontroleerde ctx en M3U-bron: niet nogmaals
  opened.length = 0;
  B.player.open(itemA, { b208Checked: true });
  eq(opened.length, 1);
  B.player.open({ type: 'live', id: 'm', title: 'M', _src: { id: 'M', kind: 'M3U / M3U8' } }, {});
  eq(opened.length, 2, 'M3U heeft geen verbindingslimiet: ongemoeid');
  eq(X.applies({ type: 'catchup', _src: SA }, {}), false);

  // 8. recover (stream startte niet terwijl de provider vol zit): zoekt verder, sluit de oorspronkelijke server uit
  opened.length = 0; conns.A = { max: 1, active: 1 }; conns.B = { max: 1, active: 0 }; Object.keys(cache).forEach((k) => delete cache[k]);
  playingNow = false; curItem = null;
  B.b208.recover(itemA, {}, SA);
  await tick(); await tick(); await tick(); await tick(); await tick();
  eq(opened.length, 1); eq(opened[0].item._src.id, 'B');
  eq(opened[0].ctx.b208Busy, ['srv-A'], 'oorspronkelijke server onthouden als bezet');

  // 9. pauze of laden telt als eigen stream: zappen binnen dezelfde provider (max 1) werkt ook als er niet 'playing' is
  opened.length = 0; modals.length = 0; conns.A = { max: 1, active: 1 }; Object.keys(cache).forEach((k) => delete cache[k]);
  playingNow = false; curItem = { type: 'live', _src: SA };
  B.player.open(itemA, {});
  await tick(); await tick();
  eq(opened.length, 1); eq(opened[0].item, itemA, 'gepauzeerde eigen stream telt als eigen');

  // 10. net gestopt of vervangen (60 s): geen eigen stream meer, provider meldt nog 1 actief, toch niet bezet
  opened.length = 0; modals.length = 0; toasts.length = 0; conns.A = { max: 1, active: 1 }; Object.keys(cache).forEach((k) => delete cache[k]);
  playingNow = false; curItem = { type: 'live', _src: SA };
  B.emit('playerOpened'); curItem = null; B.emit('playerClosed');
  B.player.open(itemA, {});
  await tick(); await tick();
  eq(opened.length, 1, 'net gestopt: gewoon openen'); eq(opened[0].item, itemA); eq(toasts.length, 0);
  // na 60 s telt de provider weer volledig: bezet, omleiden naar C
  opened.length = 0; Object.keys(cache).forEach((k) => delete cache[k]); conns.B = { max: 1, active: 1 }; conns.C = { max: 2, active: 0 };
  B.b208.recent['srv-A'] = Date.now() - 61000;
  B.player.open(itemA, {});
  await tick(); await tick(); await tick(); await tick(); await tick(); await tick();
  eq(opened.length, 1); eq(opened[0].item._src.id, 'C', 'na 60 s weer bezet: omgeleid');
  delete B.b208.recent['srv-A'];

  // 11. verse tweede controle vóór de melding: provider liep achter (eerst bezet, 3 s later vrij) = geen melding
  opened.length = 0; modals.length = 0; toasts.length = 0; Object.keys(cache).forEach((k) => delete cache[k]);
  B.b208.RECHECK_MS = 1;
  curItem = null; playingNow = false;
  const calls = { A: 0 }; const baseStatus = B.providers.providerLimit.status;
  B.providers.providerLimit.status = (s, ttl) => { if (s.id === 'A') { calls.A++; return Promise.resolve(calls.A === 1 ? { max: 1, active: 1 } : { max: 1, active: 0 }); } return Promise.resolve({ max: 1, active: 1 }); };
  B.player.open(itemA, {});
  await tick(); await tick(); await tick(); await tick(); await tick(); await tick(); await tick();
  eq(calls.A, 2, 'server A is twee keer gecontroleerd'); eq(opened.length, 1, 'na de tweede controle geopend'); eq(opened[0].item, itemA, 'op de oorspronkelijke server'); eq(modals.length, 0, 'geen melding');
  // 12. blijft bezet: melding met aantallen per server en regels in B.log
  opened.length = 0; calls.A = 0; Object.keys(cache).forEach((k) => delete cache[k]);
  const logs = []; const oldLog = B.log; B.log = (a, b) => logs.push(a + ': ' + b);
  B.providers.providerLimit.status = () => Promise.resolve({ max: 1, active: 1 });
  B.player.open(itemA, {});
  await tick(); await tick(); await tick(); await tick(); await tick(); await tick(); await tick();
  eq(opened.length, 0); eq(modals.length, 1, 'melding na de tweede controle');
  const labels = modals[0].body ? null : null; void labels;
  eq(logs.filter((l) => /bezet/.test(l)).length >= 3, true, 'B.log met bezet per server'); eq(logs.some((l) => /Server A 1\/1/.test(l)), true, 'B.log met aantallen');
  eq(modals[0].body.kids.filter((k) => k.attrs && /b208-watch/.test(k.tag)).length, 0, 'zonder account geen regels over wie kijkt');

  // 13. met list_streams: regels onder de serverrijen; fouten, Gratis (locked) en time-out stil negeren
  const watchRows = (m) => m.body.kids.filter((k) => /b208-watch/.test(k.tag)).map((k) => k.kids);
  async function bezet(listStreams) {
    modals.length = 0; opened.length = 0; Object.keys(cache).forEach((k) => delete cache[k]);
    B.account = { listStreams }; B.b208.WATCH_TIMEOUT_MS = 5;
    B.player.open(itemA, {});
    for (let i = 0; i < 9; i++) await tick();
    return modals[0];
  }
  let md = await bezet(() => Promise.resolve({ limit: 3, streams: [{ deviceName: 'Woonkamer-TV', profileName: 'Anne', title: 'NPO 1', current: false, lastSeen: new Date() }, { deviceName: 'Oud', profileName: 'Bas', title: 'X', lastSeen: new Date(Date.now() - 120000) }] }));
  eq(md.body.kids.length, 3 + 1, 'drie serverrijen en een regel over wie kijkt');
  eq(watchRows(md), ['Anne op Woonkamer-TV kijkt NPO 1'], 'regel onder de serverrijen');
  md = await bezet(() => Promise.resolve({ limit: 3, streams: [] }));
  eq(watchRows(md).length, 1); eq(watchRows(md)[0].indexOf('Geen ander apparaat van je account kijkt') === 0, true, 'lege lijst: uitleg');
  md = await bezet(() => Promise.resolve({ locked: true }));
  eq(watchRows(md).length, 0, 'Gratis (locked): niets extra');
  md = await bezet(() => Promise.reject(new Error('x')));
  eq(!!md && watchRows(md).length === 0, true, 'fout: melding zonder extra regels');
  md = await bezet(() => new Promise(() => {}));
  eq(!!md && watchRows(md).length === 0, true, 'time-out: melding zonder extra regels');
  delete B.account;
  B.log = oldLog; B.providers.providerLimit.status = baseStatus;

  console.log('build208_test: ' + n + ' controles geslaagd');
})().catch((e) => { console.error(e); process.exit(1); });
