// Deelpagina en deelafbeelding van BingrTV (build 227): titel/index.php?btv=<uuid> en titel/btv-og.php?id=<uuid>,
// met php -S en een neppe Supabase-functie (action share). Zonder php wordt de test overgeslagen.
'use strict';
const assert = require('assert');
const http = require('http');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

if (spawnSync('php', ['-r', 'exit(function_exists("curl_init") ? 0 : 1);']).status !== 0) { console.log('btvshare_test: php (met curl) ontbreekt, overgeslagen'); process.exit(0); }

const ROOT = path.join(__dirname, '..', '..');
const U = (n) => '00000000-0000-4000-8000-00000000000' + n;
const SECRET = 'SECRETSIG123';
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000, 7)]);
let shareCalls = 0, lastKey = '', lastBody = null;

const stub = http.createServer((req, res) => {
  const base = 'http://127.0.0.1:' + stub.address().port;
  const json = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url.startsWith('/functions/v1/bingrtv') && req.method === 'POST') {
    let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
      lastKey = String(req.headers.apikey || ''); lastBody = JSON.parse(b); shareCalls++;
      const id = lastBody.id, n = id.slice(-1);
      if (lastBody.action !== 'share' || n === '9') return json(404, { ok: false, error: 'unknown_item' });
      const covers = { 1: base + '/c/ok?sig=' + SECRET, 2: 'https://evil.example/x.jpg?sig=' + SECRET, 3: base + '/c/big?sig=' + SECRET,
        4: base + '/c/html?sig=' + SECRET, 5: base + '/c/fake?sig=' + SECRET };
      json(200, { ok: true, title: n === '1' ? 'Noorse Kerst "Lodge" <b>' : 'Titel ' + n, description: n === '1' ? 'Een <script>alert(1)</script> gezellige serie.' : '', cover: covers[n] });
    });
    return;
  }
  if (req.url.startsWith('/c/')) {
    const k = req.url.split('?')[0].slice(3);
    if (k === 'ok') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(JPG); }
    if (k === 'big') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(4 * 1024 * 1024, 1)])); }
    if (k === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html>x</html>'); }
    if (k === 'fake') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end('<html>geen jpeg</html>'); }
  }
  res.writeHead(404); res.end();
});

function get(port, p, headers) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: p, headers: headers || {} }, (r) => {
      const ch = []; r.on('data', (d) => ch.push(d)); r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body: Buffer.concat(ch) }));
    }).on('error', reject);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  const sp = stub.address().port, pp = 18000 + Math.floor(Math.random() * 1500);
  const tmp = require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'btvshare-'));
  const php = spawn('php', ['-d', 'sys_temp_dir=' + tmp, '-S', '127.0.0.1:' + pp, '-t', ROOT], {
    env: Object.assign({}, process.env, { BINGR_SUPABASE_URL: 'http://127.0.0.1:' + sp, BINGR_BTV_TEST_HOST: '1' }), stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i++) { try { await get(pp, '/titel/btv-og.php'); break; } catch (e) { await sleep(100); } }

    // deelpagina van een zichtbaar item
    let r = await get(pp, '/titel/?btv=' + U(1) + '&lang=nl');
    let html = r.body.toString();
    assert.strictEqual(r.status, 200);
    assert.ok(/<meta property="og:title" content="Noorse Kerst &quot;Lodge&quot; &lt;b&gt;">/.test(html), 'og:title (veilig geescaped)');
    assert.ok(html.includes('og:image" content="https://bingr.online/titel/btv-og.php?id=' + U(1) + '"'), 'og:image = btv-og.php');
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'), 'twitter:card');
    assert.ok(html.includes('og:description" content="Een &lt;script&gt;alert(1)&lt;/script&gt; gezellige serie."'), 'omschrijving geescaped');
    assert.ok(!html.includes('<script>alert(1)'), 'geen ingevoegd script');
    assert.ok(/name="robots" content="noindex,nofollow"/.test(html) && /noindex/.test(String(r.headers['x-robots-tag'])), 'noindex');
    assert.ok(html.includes('href="bingr://bingrtv?id=' + U(1) + '"'), 'knop: open in app');
    assert.ok(html.includes('href="../web/#/btv/' + U(1) + '"'), 'knop: webspeler');
    assert.ok(html.includes('og:url" content="https://bingr.online/titel/?btv=' + U(1) + '"'), 'canonieke link');
    assert.ok(html.includes('BingrTV'), 'pill BingrTV');
    assert.ok(!html.includes(SECRET), 'ondertekende link nooit in de pagina');
    assert.ok(lastKey.startsWith('sb_publishable_'), 'functie aangeroepen met de publieke sleutel');
    assert.deepStrictEqual(lastBody, { action: 'share', id: U(1) });

    // build 228: de deelpagina neemt een serie-uuid of een video-uuid aan en geeft die ongewijzigd (kleine letters) door aan de functie;
    // wat de functie niet kent (niet zichtbaar, live-only) blijft de generieke pagina
    r = await get(pp, '/titel/?btv=' + U(1).toUpperCase() + '&lang=nl');
    assert.deepStrictEqual(lastBody, { action: 'share', id: U(1) }, 'uuid in kleine letters naar de functie');
    assert.ok(r.body.toString().includes('og:image" content="https://bingr.online/titel/btv-og.php?id=' + U(1) + '"'), 'og:image met genormaliseerd uuid');

    // Engels
    r = await get(pp, '/titel/?btv=' + U(1) + '&lang=en');
    assert.ok(r.body.toString().includes('Watch') || r.body.toString().includes('lang="en"'), 'Engelse variant');

    // cache: tweede verzoek roept de functie niet opnieuw aan
    const before = shareCalls;
    await get(pp, '/titel/?btv=' + U(1));
    assert.strictEqual(shareCalls, before, 'titel en omschrijving uit de cache');

    // onbekend item, ongeldig formaat en lege waarde: nette generieke pagina
    for (const q of [U(9), 'geen-uuid', '', U(1) + 'x', "' OR 1=1 --", '../../etc/passwd']) {
      r = await get(pp, '/titel/?btv=' + encodeURIComponent(q));
      html = r.body.toString();
      assert.strictEqual(r.status, 200, 'generieke pagina voor ' + q);
      assert.ok(html.includes('Titel niet gevonden'), 'generieke tekst voor ' + q);
      assert.ok(!html.includes('bingr://bingrtv'), 'geen app-knop voor ' + q);
      assert.ok(html.includes('/assets/img/nl/tv_home.jpg'), 'algemene afbeelding voor ' + q);
      assert.ok(/noindex/.test(html));
    }
    // de bestaande titelpagina werkt nog
    r = await get(pp, '/titel/?type=movie&q=Test');
    assert.ok(r.status === 200 && r.body.toString().includes('bingr://title?'), 'gewone titellink ongewijzigd');
    r = await get(pp, '/titel/');
    assert.ok(r.body.toString().includes('Link onvolledig'), 'zonder parameters: bestaande melding');

    // deelafbeelding
    r = await get(pp, '/titel/btv-og.php?id=' + U(1));
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.headers['content-type'], 'image/jpeg');
    assert.ok(/public/.test(r.headers['cache-control']) && /max-age=86400/.test(r.headers['cache-control']), 'Cache-Control public 1 dag');
    assert.ok(r.body.equals(JPG), 'cover ongewijzigd doorgegeven');
    assert.ok(!JSON.stringify(r.headers).includes(SECRET), 'geen link in headers');
    const b2 = shareCalls; r = await get(pp, '/titel/btv-og.php?id=' + U(1)); assert.ok(r.body.equals(JPG) && shareCalls === b2, 'afbeelding uit de cache');

    const generic = require('fs').readFileSync(path.join(ROOT, 'assets/img/nl/tv_home.jpg'));
    for (const [id, why] of [[U(2), 'andere host'], [U(3), 'te groot'], [U(4), 'verkeerd content-type'], [U(5), 'geen echte afbeelding'], [U(9), 'onbekend item'], ['xyz', 'geen uuid'], ['', 'geen id']]) {
      r = await get(pp, '/titel/btv-og.php?id=' + encodeURIComponent(id));
      assert.strictEqual(r.status, 200, why);
      assert.ok(r.body.equals(generic), 'algemene afbeelding bij ' + why);
      assert.ok(!r.body.toString('latin1').includes(SECRET) && !JSON.stringify(r.headers).includes(SECRET), 'niets lekken bij ' + why);
      assert.ok(!/unknown_item|evil/.test(r.body.toString('latin1').slice(0, 300)), 'geen foutmelding bij ' + why);
    }
    console.log('btvshare_test: ok');
  } finally { php.kill(); stub.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
