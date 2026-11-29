/*
 * Abonnement van het account (Gratis / Lifetime). De server bepaalt wat mag: device-auth `entitlements`
 * (ook als `entitlements` in de antwoorden van `config` en `heartbeat`) →
 *   {plan:'free'|'lifetime', limits:{streams, devices, servers:int|null},
 *    features:{stats, now_watching, trakt, multi_server, themes, continue_watching, kids_profiles, opensubtitles},
 *    upgrade:{url, link, price, price_en}, plans:{free:{…}, lifetime:{…}}}
 * Build 157: Gratis 2 apparaten (was 8); Verder kijken, kinderprofielen en OpenSubtitles horen bij Lifetime. Ontbreekt een
 * van die drie sleutels in het antwoord (oudere server), dan staat hij uit (= Gratis), ook bij Lifetime (docs/ACCOUNT.md).
 * Per account bewaard (bingr.web.plan.<user-id>). Weet de browser nog niets en lukt het ophalen niet (netwerkfout,
 * oude backend), dan geldt Lifetime: niemand raakt iets kwijt door een storing. Zegt de server `feature_locked`,
 * dan gaat dat onderdeel wél op slot. Upgraden gebeurt op bingr.online/upgrade/ (nieuw tabblad).
 * Build 167 (alleen Lifetime): ook `access` ('full' | 'activate'; ontbreekt = 'full') en `lifetime_only` (alleen als de
 * server het meestuurt); wat daarmee gebeurt staat in lifetime.js.
 */
(function () {
  'use strict';
  var B = window.B;
  var A = B.account;
  var L = function () { return B.L.apply(null, arguments); };
  var P = B.plan = {};

  var UPGRADE_URL = 'https://bingr.online/upgrade/';
  var OLD_FEATURES = ['stats', 'now_watching', 'trakt', 'multi_server', 'themes'];
  // build 157: ontbreekt de sleutel, dan uit (niet: volgens het abonnement)
  var NEW_FEATURES = ['continue_watching', 'kids_profiles', 'opensubtitles'];
  var FEATURES = P.FEATURES = OLD_FEATURES.concat(NEW_FEATURES);
  var CACHE_V = 157;
  // gelijktijdige kijkers: Bingr-telling op de server, los van de limiet van de IPTV-provider.
  // Alleen de terugval als `plans` in het antwoord ontbreekt (build 157: Gratis 2 apparaten, was 8).
  P.FREE = { streams: 1, devices: 2, servers: 1 };
  P.LIFETIME = { streams: 3, devices: 15, servers: null };

  var cur = null;      // laatste antwoord van de server (genormaliseerd), of null
  var curUser = null;

  function key(uid) { return uid ? 'plan.' + uid : null; }
  /** build 167: lifetime_only van de server (alleen als enabled true is), anders null. */
  function lifetimeOnly(lo) {
    if (!lo || typeof lo !== 'object' || B.bool(lo.enabled) !== true) return null;
    var str = function (v) { return typeof v === 'string' && v ? v : null; };
    var code = str(lo.code);
    if (code && !/^[A-Za-z0-9-]{4,40}$/.test(code)) code = null;
    var pct = B.int(lo.discount_pct);
    return { enabled: true, announced: B.bool(lo.announced) === true, cutover_at: str(lo.cutover_at), code: code,
      code_valid_until: str(lo.code_valid_until), discount_pct: pct != null && pct > 0 && pct < 100 ? pct : null, trial_until: str(lo.trial_until) };
  }
  function existingFrom(pm) {
    var t = pm && typeof pm === 'object' && typeof pm.existing_from === 'string' ? Date.parse(pm.existing_from) : NaN;
    return isFinite(t) ? t : null;
  }
  function ms(iso) { var t = typeof iso === 'string' ? Date.parse(iso) : NaN; return isFinite(t) ? t : null; }
  function posInt(v, def) { var n = B.int(v); return n != null && n > 0 ? n : def; }

  function planLimits(raw, base) {
    if (!raw || typeof raw !== 'object') return B.copy(base);
    return { streams: posInt(raw.streams, base.streams), devices: posInt(raw.devices, base.devices),
      servers: B.has(raw, 'servers') ? (raw.servers == null ? null : posInt(raw.servers, base.servers)) : base.servers };
  }

  /**
   * Antwoord van de server → vaste vorm; null als het geen geldig abonnement is.
   * legacy = een cache van vóór build 157 (de nieuwe sleutels bestonden toen nog niet): die volgen dan het abonnement
   * tot het volgende antwoord van de server, zodat Lifetime niet even op slot gaat.
   */
  P.normalize = function (raw, legacy) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.entitlements && typeof raw.entitlements === 'object' && !raw.plan) raw = raw.entitlements;
    var plan = String(raw.plan || '').toLowerCase();
    if (plan !== 'free' && plan !== 'lifetime') return null;
    var base = plan === 'free' ? P.FREE : P.LIFETIME;
    var lim = raw.limits || {};
    var servers = B.has(lim, 'servers') ? (lim.servers == null ? null : posInt(lim.servers, base.servers)) : base.servers;
    var f = raw.features || {};
    var features = {};
    OLD_FEATURES.forEach(function (k) { features[k] = B.has(f, k) ? B.bool(f[k]) === true : plan === 'lifetime'; });
    NEW_FEATURES.forEach(function (k) { features[k] = B.has(f, k) ? B.bool(f[k]) === true : (legacy ? plan === 'lifetime' : false); });
    var pl = raw.plans && typeof raw.plans === 'object' ? raw.plans : {};
    var up = raw.upgrade || {};
    var url = typeof up.url === 'string' && /^https:\/\//i.test(up.url) ? up.url : UPGRADE_URL;
    return {
      plan: plan,
      limits: { streams: posInt(lim.streams, base.streams), devices: posInt(lim.devices, base.devices), servers: servers },
      features: features,
      upgrade: { url: url, link: up.link == null ? true : B.bool(up.link) === true,
        price: typeof up.price === 'string' && up.price ? up.price : '€ 4,99',
        price_en: typeof up.price_en === 'string' && up.price_en ? up.price_en : '€4.99' },
      plans: { free: planLimits(pl.free, P.FREE), lifetime: planLimits(pl.lifetime, P.LIFETIME) },
      access: raw.access === 'activate' ? 'activate' : 'full',
      lifetime_only: lifetimeOnly(raw.lifetime_only),
      // build 181: Bingr Premium (web/js/premium.js); null = oudere server
      premium: B.premium ? B.premium.normalize(raw.premium) : null,
      // build 201: einde van de gratis toegang (epoch-ms) als de server premium.existing_from meestuurt
      existing_from: existingFrom(raw.premium) != null ? existingFrom(raw.premium) : (typeof raw.existing_from === 'number' && isFinite(raw.existing_from) ? raw.existing_from : null),
      v: CACHE_V,
      at: Date.now()
    };
  };

  function fallback() {
    return { plan: 'lifetime', assumed: true, limits: B.copy(P.LIFETIME),
      features: allFeatures(true),
      upgrade: { url: UPGRADE_URL, link: true, price: '€ 4,99', price_en: '€4.99' },
      plans: { free: B.copy(P.FREE), lifetime: B.copy(P.LIFETIME) }, access: 'full', lifetime_only: null };
  }
  function allFeatures(on) { var o = {}; FEATURES.forEach(function (k) { o[k] = on; }); return o; }

  /** Cache van het ingelogde account laden (bij inloggen, ander account). */
  P.load = function () {
    var uid = A.userId && A.userId();
    if (uid === curUser && cur) return;
    if (curUser !== (uid || null)) noAnswer = false;
    curUser = uid || null;
    var stored = uid ? B.store.get(key(uid), null) : null;
    cur = stored ? P.normalize(stored, !(stored.v >= CACHE_V)) : null;
    if (cur && stored.at) cur.at = stored.at;
    // build 201: een recht van vóór deze build heeft geen tijdstip; dat telt vanaf nu (eenmalig bewaard)
    else if (cur) B.store.set(key(uid), cur);
  };

  // MARK: geldigheid van het bewaarde recht (build 201)

  var noAnswer = false;   // het laatste ophalen (of stream_start) kreeg geen antwoord
  function signed() { return !!(A.isSignedIn && A.isSignedIn()); }
  function configured() { var c = B.config || {}; return !!(c.supabaseUrl && c.supabaseKey); }
  function emitPlan() { try { B.emit('plan', P.get()); } catch (e) { /* stil */ } }
  /** Tot wanneer het bewaarde recht geldt (epoch-ms) of null (geen recht, of nog nooit een antwoord). */
  P.validUntil = function () {
    P.load();
    if (!cur || cur.assumed || typeof cur.at !== 'number') return null;
    var pm = cur.premium || null, st = pm && pm.status;
    var X = B.b201;
    if (!X) return null;
    return X.validUntil(cur.at, X.isPaid(cur.plan, st),
      X.bound(cur.plan, st, pm ? ms(pm.expires_at) : null, pm ? ms(pm.trial_until) : null, cur.existing_from));
  };
  P.cacheValid = function (now) {
    P.load();
    return !!B.b201 && B.b201.cacheValid(now == null ? Date.now() : now, cur && !cur.assumed ? cur.at : null, P.validUntil());
  };
  /** Scherm "Verbinding vereist" nodig? */
  P.connectRequired = function () { return !!B.b201 && B.b201.connectRequired(signed(), configured(), P.cacheValid(), noAnswer); };
  /** stream_start kreeg geen antwoord: mag de speler doorgaan op het bewaarde recht? */
  P.streamFailureAllowed = function () { return !B.b201 || B.b201.streamFailureAllowed(signed(), configured(), P.cacheValid()); };
  /** Geen antwoord van de server gehad (ophalen of stream_start): onthouden; zonder geldig recht komt het scherm. */
  P.noteNoAnswer = function () {
    if (noAnswer) return;
    noAnswer = true;
    if (P.connectRequired()) emitPlan();
  };
  function same(a, b) {
    if (!a || !b) return a === b;
    return JSON.stringify([a.plan, a.limits, a.features, a.upgrade, a.plans, a.access || 'full', a.lifetime_only || null, a.premium || null]) ===
      JSON.stringify([b.plan, b.limits, b.features, b.upgrade, b.plans, b.access || 'full', b.lifetime_only || null, b.premium || null]);
  }
  /** Nieuw antwoord van de server toepassen (entitlements, of het veld in config/heartbeat). true = geldig. */
  P.apply = function (raw) {
    var n = P.normalize(raw);
    if (!n) return false;
    P.load();
    var before = P.get();
    var wasNoAnswer = noAnswer;
    noAnswer = false;
    cur = n;
    var uid = A.userId && A.userId();
    if (uid) B.store.set(key(uid), n);
    if (!same(before, n) || before.assumed || wasNoAnswer) B.emit('plan', n);
    return true;
  };
  /** device-auth `entitlements` ophalen; mislukt het, dan blijft de cache (of Lifetime) staan. */
  var fetching = null;
  P.fetch = function () {
    if (!A.isSignedIn || !A.isSignedIn()) return Promise.resolve(false);
    if (fetching) return fetching;
    fetching = A.authed({ action: 'entitlements', platform: 'web' }).then(function (r) {
      return !!(r && r.ok && r.json && P.apply(r.json));
    }, function () { return false; }).then(function (ok) { fetching = null; if (!ok) P.noteNoAnswer(); return ok; });
    return fetching;
  };

  /** Het abonnement zoals de speler het nu gebruikt (nooit null). */
  P.get = function () {
    P.load();
    return cur || fallback();
  };
  P.isFree = function () { return P.get().plan === 'free'; };
  P.isKnown = function () { return !P.get().assumed; };
  /** Mag dit onderdeel? stats, now_watching, trakt, multi_server, themes, continue_watching, kids_profiles, opensubtitles. */
  P.has = function (feature) { return P.get().features[feature] !== false; };
  P.limit = function (name) { return P.get().limits[name]; };
  /** Mag er nog een server bij? (bestaande servers blijven altijd bruikbaar) */
  P.canAddServer = function (count) {
    if (P.has('multi_server')) return true;
    var max = P.limit('servers');
    return max == null || count < max;
  };
  /** Standaardlimieten van beide abonnementen voor de vergelijking (`plans` van de server, anders 1/2/1 en 3/15/onbeperkt). */
  P.plans = function () { var p = P.get(); return p.plans || { free: P.FREE, lifetime: P.LIFETIME }; };

  /**
   * Build 157: kinderprofiel opslaan. Met Gratis kan er geen kinderprofiel bij komen (nieuw of een profiel ombouwen); een
   * bestaand kinderprofiel blijft een kinderprofiel met dezelfde leeftijd (alleen te lezen, blijft gefilterd).
   * existing = het opgeslagen profiel (of null), want = {kids, ageLimit} uit het formulier → {kids, ageLimit} om op te slaan.
   */
  P.kidsSave = function (existing, want) {
    if (P.has('kids_profiles')) return { kids: !!want.kids, ageLimit: want.ageLimit != null ? want.ageLimit : null };
    if (existing && existing.kids) return { kids: true, ageLimit: existing.ageLimit != null ? existing.ageLimit : null };
    return { kids: false, ageLimit: want.ageLimit != null ? want.ageLimit : null };
  };
  /** Kinderprofiel-instellingen alleen te lezen? (Gratis, bestaand kinderprofiel) */
  P.kidsReadOnly = function (existing) { return !P.has('kids_profiles') && !!(existing && existing.kids); };

  P.price = function () { var u = P.get().upgrade; return B.lang === 'nl' ? u.price : u.price_en; };

  /** 403 {error:'feature_locked', feature} van de server? */
  P.isLockedResponse = function (r) {
    if (!r || r.status !== 403) return false;
    var j = r.json || {};
    return r.errorCode === 'feature_locked' || j.error === 'feature_locked' || j.error_code === 'feature_locked';
  };
  /** De server zegt dat dit onderdeel op slot zit: onthouden (tot het volgende antwoord van entitlements) en ophalen. */
  P.markLocked = function (feature) {
    var p = B.copy(P.get());
    if (p.features[feature] === false) return;
    if (p.assumed) { p = B.assign(fallback(), { plan: 'free', limits: B.copy(P.FREE) }); p.features = allFeatures(false); }
    p.features[feature] = false;
    delete p.assumed;
    p.v = CACHE_V;
    cur = p;   // build 201: `at` blijft het moment van het laatste echte antwoord
    var uid = A.userId && A.userId();
    if (uid) B.store.set(key(uid), cur);
    B.emit('plan', cur);
    P.fetch();
  };
  /** build 167: de server zei 403 activation_required (stream_start): onthouden tot het volgende antwoord, en ophalen. */
  P.markActivation = function () {
    var p = B.copy(P.get());
    if (p.access !== 'activate') {
      if (p.assumed) { p = B.assign(fallback(), { plan: 'free', limits: B.copy(P.FREE) }); p.features = allFeatures(false); }
      p.access = 'activate';
      delete p.assumed;
      p.v = CACHE_V;
      cur = p;   // build 201: `at` blijft het moment van het laatste echte antwoord
      var uid = A.userId && A.userId();
      if (uid) B.store.set(key(uid), cur);
      B.emit('plan', cur);
    }
    P.fetch();
  };
  /** 403 {error:'activation_required'} van de server? */
  P.isActivationResponse = function (r) {
    if (!r || r.status !== 403) return false;
    var j = r.json || {};
    return r.errorCode === 'activation_required' || j.error === 'activation_required' || j.error_code === 'activation_required';
  };
  /** Limiet uit een fout (te veel streams/apparaten): {limit, plan} → het abonnement bijwerken als de server het noemt. */
  P.noteLimitError = function (info) {
    if (!info || !info.plan) return;
    var plan = String(info.plan).toLowerCase();
    var p = P.get();
    if ((plan === 'free' || plan === 'lifetime') && (p.assumed || p.plan !== plan)) P.fetch();
  };

  B.on('wipe', function () {
    B.store.keys('plan.').forEach(function (k) { B.store.del(k); });
    cur = null; curUser = null;
  });
  B.on('signedOut', function () { cur = null; curUser = null; });

  // MARK: UI (badge, upgradevenster, slotweergave)

  function U() { return B.ui; }

  /** Badge "Lifetime" met het Lifetime-icoon (los, of als waarde in een instellingenrij). */
  P.badge = function (cls) {
    var u = U();
    return u.h('span.plan-badge' + (cls ? '.' + cls : ''), { title: L('Available with Lifetime') }, [u.icon('lifetime', 'plan-badge-ic'), u.h('span', 'Lifetime')]);
  };

  function featureLine(reason) {
    var p = P.get();
    switch (reason) {
      case 'stats': return L('See how much you watch per day, per profile and per title.');
      case 'now_watching': return L('See who on your account is watching right now, and what.');
      case 'trakt': return L('Sync what you watch with Trakt and check off what you’ve already seen.');
      case 'servers': case 'multi_server': {
        var n = p.limits.servers || P.FREE.servers;
        return n === 1 ? L('With Free you can use %d server. Servers you already have keep working.', n) : L('With Free you can use %d servers. Servers you already have keep working.', n);
      }
      case 'themes': return L('Choose your own accent color for each profile. With Free, Bingr stays red.');
      // build 128: "tot 3": de limiet van Bingr; de IPTV-aanbieder kan minder toestaan
      case 'streams': return L('With Lifetime you can watch on up to %d screens at the same time.', P.plans().lifetime.streams);
      case 'devices': return L('With Lifetime you can use Bingr on %d devices.', P.plans().lifetime.devices);
      // build 157
      case 'continue_watching': return L('Pick up where you left off, on all your devices. Your progress is kept, so it’s there right away after upgrading.');
      case 'kids_profiles': return L('Make kids profiles that only see kids channels and titles within an age limit. Existing kids profiles stay filtered.');
      case 'opensubtitles': return L('Search and download subtitles from OpenSubtitles. Subtitles in the stream itself stay free.');
      default: return null;
    }
  }

  /** Vergelijking Gratis en Lifetime: altijd de standaard van beide abonnementen (`plans`), nooit de eigen limieten. */
  P.compareTable = function (highlight) {
    var u = U(), h = u.h, pl = P.plans();
    var free = pl.free, life = pl.lifetime;
    function yes() { return h('span.plan-yes', [u.icon('check')]); }
    function no() { return h('span.plan-no', '–'); }
    function num(v) { return v == null ? L('Unlimited') : String(v); }
    var rows = [
      ['streams', L('Screens at the same time'), num(free.streams), life.streams > 1 ? L('up to %d', life.streams) : num(life.streams)],
      ['devices', L('Devices'), num(free.devices), num(life.devices)],
      ['servers', L('Servers'), num(free.servers), num(life.servers)],
      ['stats', L('Statistics'), null, null],
      ['now_watching', L('Watching now'), null, null],
      ['trakt', 'Trakt', null, null],
      ['themes', L('Accent colors'), null, null],
      // build 157
      ['continue_watching', L('Continue watching'), null, null],
      ['kids_profiles', L('Kids profiles'), null, null],
      ['opensubtitles', L('OpenSubtitles subtitles'), null, null],
      ['profiles', L('Profiles'), true, null],
      ['mylist', L('My List'), true, null]
    ];
    var hl = highlight === 'multi_server' ? 'servers' : highlight;
    var tbl = h('div.plan-cmp', { role: 'table' }, [
      h('div.plan-cmp-row.plan-cmp-head', { role: 'row' }, [h('span', { role: 'columnheader' }, ''),
        h('span', { role: 'columnheader' }, B.lifetime ? B.lifetime.freeLabel() : L('Free')), h('span.plan-cmp-life', { role: 'columnheader' }, 'Lifetime')])
    ]);
    rows.forEach(function (r) {
      tbl.appendChild(h('div.plan-cmp-row' + (r[0] === hl ? '.hl' : ''), { role: 'row' }, [
        h('span.plan-cmp-l', { role: 'rowheader' }, r[1]),
        h('span', { role: 'cell' }, r[2] === true ? [yes()] : r[2] != null ? [r[2]] : [no()]),
        h('span.plan-cmp-life', { role: 'cell' }, r[3] != null ? [r[3]] : [yes()])
      ]));
    });
    return tbl;
  };

  /** Knop/tekst om te upgraden (alleen een link als de server dat toestaat). */
  P.upgradeAction = function (onOpen) {
    var u = U(), up = P.get().upgrade;
    if (!up.link) return u.h('p.muted.small.plan-note', L('You upgrade on bingr.online, signed in with this account.'));
    return u.button(L('Upgrade on bingr.online'), function () {
      // build 167: met de eigen kortingscode (?code=) als de server die meestuurt
      try { window.open(B.lifetime ? B.lifetime.upgradeUrl() : up.url, '_blank', 'noopener'); } catch (e) { /* stil */ }
      if (onOpen) onOpen();
    }, { primary: true, icon: 'link', cls: 'plan-cta' });
  };

  // Tegelijk kijken: de limiet van Bingr is niet de enige; ook de IPTV-aanbieder bepaalt het aantal verbindingen
  var PROVIDER_NOTE = 'How many you can watch at once also depends on your IPTV provider.';

  /** Upgradevenster; reason = het onderdeel waarom het opent (stats, now_watching, trakt, servers, themes, streams, devices,
   *  continue_watching, kids_profiles, opensubtitles). */
  P.sheet = function (reason) {
    var u = U(), h = u.h, p = P.get();
    var dlg = null;
    var body = h('div.plan-sheet');
    // build 181: Bingr Premium. Abonnement: plan, verlengt op en Abonnement beheren; nog geen Premium en de groep doet mee:
    // de plannen (afrekenen op bingr.online). Lifetime en alles daarbuiten: zoals voorheen.
    var pm = p.premium, PM = B.premium;
    if (PM && pm && !p.assumed && (PM.isSubscription(pm) || (pm.enabled && !pm.active))) {
      if (PM.isSubscription(pm)) {
        body.appendChild(h('div.plan-hero', [h('div.plan-mark', [u.icon('lifetime')]), PM.statusBlock(pm)]));
        body.appendChild(P.compareTable(null));
      } else {
        body.appendChild(h('div.plan-hero', [h('div.plan-mark', [u.icon('lifetime')]), h('div', [h('div.plan-title', L('Choose your plan'))])]));
        var why = featureLine(reason);
        if (why) body.appendChild(h('p.plan-why', why.replace(/Lifetime/g, 'Premium')));
        body.appendChild(PM.offer(pm, function () { dlg.close(); }));
      }
      body.appendChild(h('p.muted.small.plan-note', L(PROVIDER_NOTE)));
      body.appendChild(h('div.dlg-buttons', [u.button(L('Close'), function () { dlg.close(); }, { primary: PM.isSubscription(pm) })]));
      dlg = u.modal({ title: '', body: body, cls: 'plan-dlg' });
      return dlg;
    }
    if (p.plan === 'lifetime' && !p.assumed) {
      body.appendChild(h('div.plan-hero', [h('div.plan-mark', [u.icon('lifetime')]), h('div', [h('div.plan-title', 'Bingr Lifetime'),
        h('div.muted.small', L('You have Lifetime. Thanks for supporting Bingr!'))])]));
      body.appendChild(P.compareTable(null));
      body.appendChild(h('p.muted.small.plan-note', L(PROVIDER_NOTE)));
      body.appendChild(h('div.dlg-buttons', [u.button(L('Close'), function () { dlg.close(); }, { primary: true })]));
      dlg = u.modal({ title: '', body: body, cls: 'plan-dlg' });
      return dlg;
    }
    body.appendChild(h('div.plan-hero', [h('div.plan-mark', [u.icon('lifetime')]), h('div', [
      h('div.plan-title', L('Upgrade to Lifetime')),
      h('div.plan-price', L('%@ one-time', P.price()))
    ])]));
    var line = featureLine(reason);
    if (line) body.appendChild(h('p.plan-why', line));
    // build 167: aankondiging "Bingr wordt Lifetime op …" met de eigen kortingscode
    var ltNote = B.lifetime && B.lifetime.sheetNote();
    if (ltNote) body.appendChild(ltNote);
    body.appendChild(P.compareTable(reason));
    body.appendChild(h('p.muted.small.plan-note', L('Pay once, no subscription. Applies to your whole account, on all your devices.')));
    body.appendChild(h('p.muted.small.plan-note', L(PROVIDER_NOTE)));
    body.appendChild(h('div.dlg-buttons', [P.upgradeAction(function () { dlg.close(); }), u.button(L('Close'), function () { dlg.close(); })]));
    dlg = u.modal({ title: '', body: body, cls: 'plan-dlg' });
    return dlg;
  };

  /** Slotweergave voor een hele pagina (Statistieken). */
  P.lockedView = function (reason, title) {
    var u = U(), h = u.h;
    return h('div.plan-locked', [
      h('div.plan-lock-ic', [u.icon('lock')]),
      P.badge(),
      h('h2', title),
      h('p.muted', featureLine(reason) || ''),
      h('div.dlg-buttons.center', [u.button(L('Upgrade to Lifetime'), function () { P.sheet(reason); }, { primary: true, icon: 'lifetime' })])
    ]);
  };

  /** Slotrij in plaats van een rij met tegels (build 157: Verder kijken): titel met badge, uitleg en de knop. */
  P.lockedRow = function (reason, title) {
    var u = U(), h = u.h;
    return h('section.row.plan-row', [
      h('div.row-head', [h('h2.row-title', title), P.badge()]),
      h('div.plan-upsell', [u.icon('lock', 'plan-row-ic'), h('span.plan-upsell-t', featureLine(reason) || L('Available with Lifetime')),
        u.button(L('Upgrade to Lifetime'), function () { P.sheet(reason); }, { cls: 'small', icon: 'lifetime' })])
    ]);
  };

  /** Waarde voor de rij Abonnement: "Gratis · 1 scherm tegelijk · 2 apparaten · 1 server". */
  P.summary = function () {
    var p = P.get(), l = p.limits;
    var srv = l.servers == null ? L('unlimited servers') : (l.servers === 1 ? L('1 server') : L('%d servers', l.servers));
    return [l.streams === 1 ? L('1 screen at once') : L('up to %d screens at once', l.streams), L('%d devices', l.devices), srv].join(' · ');
  };
  P.name = function () {
    // build 181: een abonnement heet naar zijn plan ("Premium jaarlijks"), nooit "Lifetime"
    var pm = P.get().premium;
    if (B.premium && B.premium.isSubscription(pm)) return B.premium.planName(pm.plan);
    return P.isFree() ? L('Free') : 'Lifetime';
  };
})();
