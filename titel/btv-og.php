<?php
// bingr.online/titel/btv-og.php?id=<uuid>: de 16:9-cover van een BingrTV-serie als publieke deelafbeelding (og:image van de
// deelpagina titel/?btv=<uuid>). Vraagt de functie bingrtv (action share) op, haalt de cover server-side op en levert hem met
// Cache-Control public (1 dag). Alleen host bingrtv.bingr.online, jpeg/png/webp tot 3 MB. De ondertekende link en de sleutel
// worden nooit gelogd of getoond; bij elke afwijking volgt de algemene Bingr-afbeelding.
declare(strict_types=1);
require __DIR__ . '/btv-lib.php';

function generic(): void {
  $f = __DIR__ . '/../assets/img/nl/tv_home.jpg';
  header('Content-Type: image/jpeg');
  header('Cache-Control: public, max-age=300');
  header('X-Robots-Tag: noindex, nofollow');
  header('X-Content-Type-Options: nosniff');
  if (is_file($f)) readfile($f); else http_response_code(404);
  exit;
}

$id = btv_uuid($_GET['id'] ?? '');
if ($id === '') generic();

$file = btv_cache_dir() . '/i-' . sha1('v1|' . $id) . '.bin';
if (is_file($file) && time() - (int)@filemtime($file) < 86400) {
  $raw = (string)@file_get_contents($file);
  $nl = strpos($raw, "\n");
  if ($nl !== false) {
    $mime = substr($raw, 0, $nl);
    if (in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
      header('Content-Type: ' . $mime);
      header('Cache-Control: public, max-age=86400');
      header('X-Robots-Tag: noindex, nofollow');
      header('X-Content-Type-Options: nosniff');
      echo substr($raw, $nl + 1);
      exit;
    }
  }
}

[$code, $j] = btv_call_share($id);
$cover = $code === 200 && is_array($j) && ($j['ok'] ?? false) === true && is_string($j['cover'] ?? null) ? $j['cover'] : '';
$img = $cover !== '' ? btv_fetch_cover($cover) : null;
unset($cover, $j);
if ($img === null) generic();
btv_cache_write($file, $img[1] . "\n" . $img[0]);
header('Content-Type: ' . $img[1]);
header('Cache-Control: public, max-age=86400');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
echo $img[0];
