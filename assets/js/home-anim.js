// Animaties op de homepage (build 169):
//  A1  hero: schuine wand van covers die eindeloos omhoog loopt, en de kop die woord voor woord omhoog komt
//      (build 221: echte covers van de populairste films en series van de week, net als de splash van de apps)
//  B   blokken (.rv) schuiven één keer in als ze in beeld komen, met een kleine vertraging per element (--r)
//  E   prijstabel (#plansTable): rijen schuiven in, vinkjes springen tevoorschijn; ook na een nieuwe opbouw door setLang
//  G   kaart "Verder kijken waar je was": draait mee met B (CSS op .reason.in .sync)
// Zonder JS of met "minder beweging" staat alles gewoon stil en zichtbaar. De stijl staat in index.html.
// Draait na het inline-script van index.html (setLang heeft de taal dan al gezet).
(function () {
  'use strict';
  var root = document.documentElement;
  root.classList.add('anim-ok'); // CSS-vangnet (show na 3 s) is niet meer nodig: dit script regelt het
  var reduce = false;
  try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var hasIO = 'IntersectionObserver' in window;

  // ---------- A1: covers ----------
  // Build 221: dezelfde echte covers als de splash van de apps: de 10 populairste films en 10 populairste series van de week
  // uit de openbare functie `splash-covers` (zonder login; de TMDB-sleutel staat alleen op de server). Het antwoord wordt
  // hooguit eens per 24 uur ververst en lokaal onthouden. Lukt dat niet (offline, fout, minder dan 6 covers), dan blijft de
  // wand met verzonnen titels uit de App Store-generator (tools/make_covers.mjs) staan.
  var IDS = ['noordlicht', 'haven', 'nachtrit', 'polder', 'stillestad', 'kustlijn', 'stationzero', 'archief', 'glas',
    'vuurlinie', 'diepzee', 'wolfsuur', 'zomer', 'dex', 'piraten', 'ekster', 'erfenis', 'kortsluiting'];
  var SPEED = 34; // px per seconde
  var PACE = [1, 0.86, 0.95, 0.8, 1.06, 0.9, 0.98]; // per kolom een iets andere snelheid
  var CACHE_KEY = 'bingr.heroCovers', CACHE_MAX = 24 * 3600 * 1000, WAIT = 2500;
  var hero = document.querySelector('.hero');
  var wall = hero && hero.querySelector('.wall');
  var built = 0, builtCols = 0;
  var real = null; // lijst van https-URL's (image.tmdb.org) zodra bekend

  function fallbackSrc(id) {
    var l = root.lang === 'en' ? 'en' : 'nl';
    return 'assets/img/covers/' + l + '/' + id + '.webp';
  }
  // Antwoord van de server -> covers (eerst films, dan series, afwisselend), alleen https-URL's van image.tmdb.org;
  // w500 wordt w342 (genoeg voor 200 px breed op een scherm met dubbele dichtheid en veel lichter).
  function parseCovers(o) {
    if (!o || o.ok !== true) return [];
    function list(a) {
      var out = [];
      (Array.isArray(a) ? a : []).slice(0, 10).forEach(function (it) {
        var s = it && typeof it.poster === 'string' ? it.poster : '', u;
        try { u = new URL(s); } catch (e) { return; }
        if (u.protocol !== 'https:' || u.hostname !== 'image.tmdb.org') return;
        out.push(u.href.replace('/t/p/w500/', '/t/p/w342/'));
      });
      return out;
    }
    var m = list(o.movies), t = list(o.tv), res = [];
    for (var i = 0; i < Math.max(m.length, t.length); i++) {
      if (i < m.length) res.push(m[i]);
      if (i < t.length) res.push(t[i]);
    }
    return res.length >= 6 ? res : [];
  }
  function readCache() {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && Array.isArray(c.urls) && c.urls.length >= 6 && typeof c.at === 'number') return c;
    } catch (e) {}
    return null;
  }
  function writeCache(urls) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), urls: urls })); } catch (e) {}
  }
  function fetchCovers(done) {
    var cfg = window.BINGR_SUPABASE;
    if (!cfg || !cfg.url || !window.fetch) return done([]);
    var ctl = 'AbortController' in window ? new AbortController() : null;
    var t = ctl ? setTimeout(function () { ctl.abort(); }, 5000) : 0;
    fetch(cfg.url + '/functions/v1/splash-covers', {
      headers: { apikey: cfg.anonKey, Accept: 'application/json' }, signal: ctl ? ctl.signal : undefined, credentials: 'omit'
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { clearTimeout(t); done(parseCovers(j)); })
      .catch(function () { clearTimeout(t); done([]); });
  }

  function buildWall() {
    if (!wall) return;
    var items = real && real.length ? real.map(function (u) { return { src: u, real: true }; })
      : IDS.map(function (id) { return { src: fallbackSrc(id), real: false }; });
    // hoogte die een kolom moet vullen: de wand zelf (vóór de rotatie) plus de verschuiving van de kolom
    var probe = document.createElement('div'); probe.className = 'col'; wall.appendChild(probe);
    var cs = getComputedStyle(probe);
    var w = probe.getBoundingClientRect().width || 180, gap = parseFloat(cs.rowGap || cs.gap) || 18;
    wall.removeChild(probe);
    var step = w * 1.5 + gap;
    var need = Math.max(8, Math.ceil((wall.offsetHeight + 200) / step) + 1);
    // zoveel kolommen als de wand breed is (op een telefoon dus minder)
    var cols = Math.min(14, Math.ceil(wall.offsetWidth / (w + gap)) + 1);
    if (need <= built && cols <= builtCols && wall.hasChildNodes()) return;
    built = need; builtCols = cols;
    wall.textContent = '';
    for (var c = 0; c < cols; c++) {
      var col = document.createElement('div');
      col.className = 'col';
      col.style.setProperty('--t', Math.round(need * step / (SPEED * PACE[c % PACE.length])) + 's');
      var seq = [];
      for (var i = 0; i < need; i++) seq.push(items[(c * 7 + i * 5) % items.length]);
      seq.concat(seq).forEach(function (it, k) {
        var im = document.createElement('img');
        im.alt = ''; im.width = 300; im.height = 450; im.decoding = 'async';
        if (k >= need || c < cols / 2 - 1.5 || c > cols / 2 + 1.5) im.loading = 'lazy'; // de middelste kolommen meteen
        if (it.real) im.referrerPolicy = 'no-referrer'; else im.setAttribute('data-loc', '');
        im.src = it.src;
        col.appendChild(im);
      });
      wall.appendChild(col);
    }
  }
  // Eerst de onthouden lijst (meteen echte covers), anders ophalen en maximaal even wachten; daarna de wand bouwen.
  var cached = readCache();
  if (cached) real = cached.urls;
  var started = false;
  function start() { if (started) return; started = true; clearTimeout(waitT); buildWall(); }
  var waitT = setTimeout(start, WAIT);
  if (cached && Date.now() - cached.at <= CACHE_MAX && Date.now() >= cached.at) start();
  else fetchCovers(function (urls) {
    if (urls.length) { real = urls; writeCache(urls); }
    if (!started) start();
    else if (urls.length && wall) { built = 0; builtCols = 0; buildWall(); } // te laat voor de wacht: alsnog wisselen
  });
  var rt = 0;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(buildWall, 300); }, { passive: true });
  // buiten beeld: de wand stilzetten
  if (hero && hasIO) new IntersectionObserver(function (es) {
    hero.classList.toggle('off', !es[0].isIntersecting);
  }).observe(hero);

  // ---------- A1: kop woord voor woord ----------
  var h1 = hero && hero.querySelector('h1');
  function split() {
    if (!h1 || h1.querySelector('.w') || h1.children.length) return; // alleen platte tekst
    var words = h1.textContent.trim().split(/\s+/);
    h1.textContent = '';
    words.forEach(function (wd, i) {
      var s = document.createElement('span');
      s.className = 'w'; s.style.setProperty('--d', i); s.textContent = wd;
      h1.appendChild(s);
      if (i < words.length - 1) h1.appendChild(document.createTextNode(' '));
    });
    h1.classList.add('split');
  }
  if (h1 && !reduce) {
    split();
    // na het inkomen niet opnieuw spelen; setLang zet de tekst terug als platte tekst, dan opnieuw opdelen (zonder animatie)
    setTimeout(function () { h1.classList.add('w-done'); }, 2200);
    if ('MutationObserver' in window) new MutationObserver(split).observe(h1, { childList: true });
  }

  // ---------- B, G en E: in beeld ----------
  var pending = [].slice.call(document.querySelectorAll('.rv'));
  var plans = document.getElementById('plansTable');

  function rowsIndex() {
    if (!plans) return;
    [].forEach.call(plans.querySelectorAll('tbody tr'), function (tr, i) { tr.style.setProperty('--r', i); });
  }
  var plansState = 'wait';
  function playPlans() {
    if (plansState !== 'wait') return;
    plansState = 'play';
    rowsIndex();
    plans.classList.remove('pl-wait');
    plans.classList.add('pl-play');
    var n = plans.querySelectorAll('tbody tr').length;
    setTimeout(function () { plansState = 'done'; plans.classList.remove('pl-play'); }, n * 70 + 1000);
  }

  function reveal(els) {
    els.forEach(function (el, i) {
      if (el.classList.contains('in')) return;
      el.style.setProperty('--r', Math.min(i, 6));
      el.classList.add('in');
    });
    pending = pending.filter(function (el) { return !el.classList.contains('in'); });
  }

  if (reduce || !hasIO) {
    reveal(pending);
    return;
  }

  if (plans) {
    plans.classList.add('pl-wait');
    // lifetime.js / setLang bouwen de tabel soms opnieuw op: tijdens het spelen de nieuwe rijen weer nummeren
    if ('MutationObserver' in window) new MutationObserver(function () { if (plansState === 'play') rowsIndex(); })
      .observe(plans, { childList: true });
  }

  var io = new IntersectionObserver(function (entries) {
    var batch = [];
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      if (e.target === plans) playPlans(); else batch.push(e.target);
    });
    if (batch.length) reveal(batch);
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  pending.forEach(function (el) { io.observe(el); });
  if (plans) io.observe(plans);

  // Vangnet: wat in (of boven) beeld staat en na 3 s nog niet zichtbaar is, gaat alsnog aan
  function inView(el) { return el.getBoundingClientRect().top < innerHeight; } // in beeld of al voorbij
  function sweep() {
    var now = Date.now(), late = [];
    pending.concat(plans && plansState === 'wait' ? [plans] : []).forEach(function (el) {
      if (!inView(el)) { el._seen = 0; return; }
      if (!el._seen) el._seen = now;
      else if (now - el._seen >= 3000) late.push(el);
    });
    late.forEach(function (el) { io.unobserve(el); if (el === plans) playPlans(); });
    late = late.filter(function (el) { return el !== plans; });
    if (late.length) reveal(late);
    if (!pending.length && (!plans || plansState !== 'wait')) clearInterval(timer);
  }
  var timer = setInterval(sweep, 1000);
  sweep();
})();
