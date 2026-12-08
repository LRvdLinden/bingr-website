<?php
// Gedeelde hulpfuncties voor de BingrTV-deelpagina (index.php?btv=<uuid>) en de deelafbeelding (btv-og.php?id=<uuid>), build 227.
// Alleen functies; dit bestand zelf geeft niets weer. De ondertekende coverlink en de sleutel worden nooit gelogd of getoond.
declare(strict_types=1);

const BTV_COVER_HOST = 'bingrtv.bingr.online';
const BTV_MAX_IMG = 3145728; // 3 MB
const BTV_TTL_OK = 600, BTV_TTL_FAIL = 120;

function btv_uuid($v): string {
  return is_string($v) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $v) === 1 ? strtolower($v) : '';
}
function btv_supabase_url(): string {
  $env = getenv('BINGR_SUPABASE_URL'); // alleen voor tests
  if (is_string($env) && preg_match('#^http://127\.0\.0\.1:\d+$#', $env)) return $env;
  $cfg = @file_get_contents(__DIR__ . '/../assets/config.js');
  if (is_string($cfg) && preg_match('#url:\s*"(https://[a-z0-9]+\.supabase\.co)"#', $cfg, $m)) return $m[1];
  return 'https://vjewsncmsxmhmhnoxwqx.supabase.co';
}
function btv_anon_key(): string {
  $cfg = @file_get_contents(__DIR__ . '/../assets/config.js');
  return is_string($cfg) && preg_match('#anonKey:\s*"([^"]+)"#', $cfg, $m) ? $m[1] : '';
}
// POST {action:"share",id} naar de functie bingrtv. Geeft [status, array|null].
function btv_call_share(string $id): array {
  $url = btv_supabase_url() . '/functions/v1/bingrtv';
  $key = btv_anon_key();
  $payload = json_encode(['action' => 'share', 'id' => $id]);
  $hdr = ['Content-Type: application/json', 'Accept: application/json', 'apikey: ' . $key];
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 2, CURLOPT_TIMEOUT => 4, CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_POST => true, CURLOPT_POSTFIELDS => $payload, CURLOPT_HTTPHEADER => $hdr, CURLOPT_USERAGENT => 'bingr.online/titel']);
  $body = curl_exec($c);
  $code = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
  curl_close($c);
  $j = is_string($body) ? json_decode($body, true) : null;
  return [$code, is_array($j) ? $j : null];
}
function btv_cache_dir(): string { return rtrim(sys_get_temp_dir(), '/') . '/bingr-btv-share'; }
function btv_cache_write(string $file, string $data): void {
  $dir = dirname($file);
  if (!is_dir($dir)) @mkdir($dir, 0700, true);
  if (!is_dir($dir) || !is_writable($dir)) return;
  $tmp = @tempnam($dir, 'w');
  if ($tmp !== false && @file_put_contents($tmp, $data) !== false) @rename($tmp, $file);
  elseif ($tmp !== false) @unlink($tmp);
  if (mt_rand(1, 200) === 1) foreach (array_slice(glob($dir . '/*') ?: [], 0, 2000) as $f) if (is_file($f) && time() - (int)@filemtime($f) > 2 * 86400) @unlink($f);
}
function btv_clean(string $s, int $max): string {
  $s = preg_replace('/[\x00-\x1f\x7f]+/u', ' ', $s) ?? '';
  $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
  return mb_substr($s, 0, $max, 'UTF-8');
}
// Titel en omschrijving van een zichtbaar item (met korte cache, zonder coverlink); null bij onbekend of een fout.
function btv_meta(string $id): ?array {
  $file = btv_cache_dir() . '/m-' . sha1('v1|' . $id) . '.json';
  if (is_file($file)) {
    $c = json_decode((string)@file_get_contents($file), true);
    $age = time() - (int)@filemtime($file);
    if (is_array($c) && $age < (!empty($c['ok']) ? BTV_TTL_OK : BTV_TTL_FAIL)) return !empty($c['ok']) ? $c['m'] : null;
  }
  [$code, $j] = btv_call_share($id);
  $ok = $code === 200 && is_array($j) && ($j['ok'] ?? false) === true && is_string($j['title'] ?? null) && btv_clean($j['title'], 200) !== '';
  $m = $ok ? ['title' => btv_clean($j['title'], 200), 'description' => btv_clean((string)($j['description'] ?? ''), 2000)] : null;
  // alleen "onbekend" (404) en gelukte antwoorden onthouden; bij een storing niet lang vasthouden
  btv_cache_write($file, json_encode($ok ? ['ok' => true, 'm' => $m] : ['ok' => false]));
  return $m;
}
// Haalt de cover op via de ondertekende link; null bij elke afwijking. Geeft [bytes, mime].
function btv_fetch_cover(string $link): ?array {
  $p = parse_url($link);
  if (!is_array($p) || ($p['scheme'] ?? '') !== 'https' || strtolower((string)($p['host'] ?? '')) !== BTV_COVER_HOST || isset($p['user']) || (isset($p['port']) && (int)$p['port'] !== 443)) {
    // alleen in tests mag de stub (127.0.0.1) de cover leveren
    $env = getenv('BINGR_BTV_TEST_HOST');
    if (!(is_string($env) && $env !== '' && is_array($p) && ($p['scheme'] ?? '') === 'http' && ($p['host'] ?? '') === '127.0.0.1')) return null;
  }
  $buf = '';
  $over = false;
  $c = curl_init($link);
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => false, CURLOPT_CONNECTTIMEOUT => 2, CURLOPT_TIMEOUT => 6, CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_USERAGENT => 'bingr.online/titel',
    CURLOPT_WRITEFUNCTION => function ($ch, $d) use (&$buf, &$over) { $buf .= $d; if (strlen($buf) > BTV_MAX_IMG) { $over = true; return 0; } return strlen($d); }]);
  curl_exec($c);
  $code = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
  $ct = strtolower(trim(explode(';', (string)curl_getinfo($c, CURLINFO_CONTENT_TYPE))[0]));
  curl_close($c);
  if ($over || $code !== 200 || $buf === '' || !in_array($ct, ['image/jpeg', 'image/png', 'image/webp'], true)) return null;
  // de inhoud moet ook echt een afbeelding van dat type zijn
  $sig = substr($buf, 0, 12);
  $real = str_starts_with($sig, "\xFF\xD8\xFF") ? 'image/jpeg' : (str_starts_with($sig, "\x89PNG\r\n\x1a\n") ? 'image/png' : (str_starts_with($sig, 'RIFF') && substr($sig, 8, 4) === 'WEBP' ? 'image/webp' : ''));
  if ($real === '' || $real !== $ct) return null;
  return [$buf, $ct];
}
