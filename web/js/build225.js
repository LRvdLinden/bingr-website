/*
 * Bingr web, build 225: de catalogus niet opnieuw verwerken als de server hetzelfde leverde, en een veranderde catalogus
 * pas toepassen als je niet kijkt of in de tv-gids zit. Pure logica (geen DOM), getest in tools/test/build225_test.js.
 *
 * Vingerafdruk: per Xtream-server een klein record in IndexedDB (`libhash:<id>`) met alleen SHA-256-waarden (hex) van de
 * zes gedownloade lijsten (categorieën en lijst van zenders, films en series), de handtekening van de verborgen
 * categorieën (id's van de categorieën die niet worden ingelezen) en één samenvattende hash van de instellingen waarmee de
 * lijsten worden omgezet. Geen adressen, namen of inloggegevens, en er wordt niets mee gelogd.
 * Het record wordt pas bewaard als de catalogus zelf is bewaard (commit); tot dan is het weg (begin).
 */
(function (root) {
  'use strict';
  var B = root.B = root.B || {};
  var X = B.b225 = B.b225 || {};

  /** Omzettingsversie: verhogen als de omzetting in providers.js (Xtream.library) verandert, dan telt elke oude hash als anders. */
  X.VERSION = 1;
  /** Groter dan dit (tekens) = niet hashen (geheugen); dan altijd opnieuw verwerken. */
  X.MAX_CHARS = 150 * 1000 * 1000;
  X.KINDS = ['live', 'movie', 'series'];

  function hex(buf) {
    var u = new Uint8Array(buf), s = '';
    for (var i = 0; i < u.length; i++) s += (u[i] < 16 ? '0' : '') + u[i].toString(16);
    return s;
  }
  /** SHA-256 (hex) van een tekst met crypto.subtle; null zonder WebCrypto (geen veilige context) of bij een te grote/ongeldige tekst. */
  X.sha256 = function (text) {
    var c = root.crypto;
    if (typeof text !== 'string' || text.length > X.MAX_CHARS || !c || !c.subtle || typeof root.TextEncoder !== 'function') return Promise.resolve(null);
    try {
      var bytes = new root.TextEncoder().encode(text);
      return c.subtle.digest('SHA-256', bytes).then(hex, function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  };
  /** Handtekening van de verborgen categorieën: de gesorteerde id's (skip = {categorie-id: true}). */
  X.signature = function (skip) { return Object.keys(skip || {}).sort().join(','); };
  /** Hash van de omzettinginstellingen (adres, gebruiker, wachtwoord en extensie komen in de stream-URL's); alleen de hex-hash blijft. */
  X.configHash = function (parts) { return X.sha256([X.VERSION].concat(parts || []).join('|')); };
  /** Hash van één soort: categorieën + lijst + handtekening. Een ontbrekende hash = null (dan niet vergelijken). */
  X.partHash = function (catsText, listText, sig) {
    return Promise.all([X.sha256(catsText), X.sha256(listText)]).then(function (h) {
      return h[0] && h[1] ? { c: h[0], l: h[1], s: String(sig || '') } : null;
    });
  };
  X.samePart = function (a, b) { return !!(a && b && a.c && a.l && a.c === b.c && a.l === b.l && a.s === b.s); };
  /** Is het bewaarde record (prev) hetzelfde als de nieuwe hashes van deze keer (cfg + per soort)? */
  X.allSame = function (prev, cfg, parts) {
    if (!prev || !cfg || prev.v !== X.VERSION || prev.cfg !== cfg || !prev.k || !parts) return false;
    for (var i = 0; i < X.KINDS.length; i++) if (!X.samePart(prev.k[X.KINDS[i]], parts[X.KINDS[i]])) return false;
    return true;
  };
  X.makeRecord = function (cfg, parts) {
    if (!cfg || !parts) return null;
    var k = {};
    for (var i = 0; i < X.KINDS.length; i++) { if (!parts[X.KINDS[i]]) return null; k[X.KINDS[i]] = parts[X.KINDS[i]]; }
    return { v: X.VERSION, cfg: cfg, k: k, at: Date.now() };
  };

  // MARK: bewaren (IndexedDB), per server

  function key(id) { return 'libhash:' + id; }
  X.load = function (id) {
    if (!B.idb) return Promise.resolve(null);
    return B.idb.get(key(id)).then(function (r) { return r && r.v === X.VERSION && r.k ? r : null; }, function () { return null; });
  };
  /** Voor het bewaren van een nieuwe catalogus: het oude record weg (een afgebroken bewaren laat zo geen record achter). */
  X.begin = function (id) { return B.idb ? B.idb.del(key(id)).catch(function () {}) : Promise.resolve(); };
  /** Na het bewaren: het record erbij zetten (alleen als het bewaren klaar is; zonder hash blijft het weg). */
  X.commit = function (id, rec, saved) {
    return Promise.resolve(saved).then(function () { return rec && B.idb ? B.idb.set(key(id), rec) : null; }).catch(function () {});
  };
  X.drop = function (id) { return X.begin(id); };

  // MARK: wanneer mag een nieuwe catalogus op het scherm komen

  /** Zit je in de speler of in Live TV (lijst of tv-gids)? Dan wisselt de bibliotheek niet onder je door. */
  X.busy = function (route, playing) {
    if (playing) return true;
    var p = route && route.parts && route.parts[0];
    return p === 'live' || p === 'guide';
  };
  /** Wachtrij met één plek: de laatste catalogus wint (een nieuwere vervangt de wachtende). */
  X.makeQueue = function () {
    var item = null;
    return {
      put: function (it) { item = it; },
      has: function () { return item != null; },
      /** De wachtende, als je niet (meer) bezig bent; anders null. */
      take: function (busy) { if (item == null || busy) return null; var it = item; item = null; return it; },
      clear: function () { item = null; }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
