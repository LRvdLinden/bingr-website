/*
 * Build 201 (versie 1.1.3): de toegangscontrole faalt dicht. Pure logica (getest in tools/test/build201_test.js); dezelfde regels
 * als Build201Logic.kt (Android) en de Apple-apps.
 *  - Het bewaarde toegangsrecht (entitlements) is alleen geldig zolang het jonger is dan de TTL (gratis of proef 7 dagen, betaald
 *    plan 30 dagen) en nooit voorbij een bekende einddatum (existing_from bij gratis, expires_at bij een abonnement; Lifetime
 *    heeft er geen). Zonder vers antwoord daarna: scherm "Verbinding vereist" in plaats van alles toestaan.
 *  - stream_start zonder antwoord (netwerkfout, 5xx, 401, timeout) speelt alleen door op een geldig bewaard recht.
 *  - Ingelogd, geen geldig recht en geen antwoord = niet toegestaan. Zonder account of Supabase-configuratie verandert er niets.
 */
(function () {
  'use strict';
  var B = window.B = window.B || {};
  var X = B.b201 = B.b201 || {};
  var DAY = 24 * 60 * 60 * 1000;
  X.FREE_TTL_MS = 7 * DAY;
  X.PAID_TTL_MS = 30 * DAY;
  X.CLOCK_SKEW_MS = 10 * 60 * 1000;

  function lc(v) { return typeof v === 'string' ? v.trim().toLowerCase() : ''; }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }

  /** Betaald = niveau Lifetime (ook een abonnement) en niet in de proef. Gratis of onbekend = korte TTL. */
  X.isPaid = function (plan, status) { return lc(plan) === 'lifetime' && lc(status) !== 'trialing'; };
  X.ttl = function (paid) { return paid ? X.PAID_TTL_MS : X.FREE_TTL_MS; };

  /** Bekende einddatum (epoch-ms) of null: gratis existing_from; Lifetime geen; abonnement of proef expires_at (en trial_until). */
  X.bound = function (plan, status, expiresAt, trialUntil, existingFrom) {
    if (lc(plan) !== 'lifetime') return num(existingFrom);
    if (lc(status) === 'lifetime') return null;
    var c = [num(expiresAt)];
    if (lc(status) === 'trialing') c.push(num(trialUntil));
    c = c.filter(function (v) { return v != null; });
    return c.length ? Math.min.apply(null, c) : null;
  };

  /** Tot wanneer het recht geldt: antwoord + TTL, nooit voorbij de einddatum. */
  X.validUntil = function (fetchedAt, paid, bound) {
    var t = fetchedAt + X.ttl(paid);
    return bound != null && bound < t ? bound : t;
  };

  /** Nooit een antwoord, of een klok die achterloopt = niet geldig. */
  X.cacheValid = function (now, fetchedAt, validUntil) {
    if (num(fetchedAt) == null || num(validUntil) == null) return false;
    if (now < fetchedAt - X.CLOCK_SKEW_MS) return false;
    return now < validUntil;
  };

  /** Scherm "Verbinding vereist": ingelogd, geconfigureerd, geen geldig recht en het laatste ophalen kreeg geen antwoord. */
  X.connectRequired = function (signedIn, configured, cacheValid, noAnswer) {
    return !!signedIn && !!configured && !cacheValid && !!noAnswer;
  };

  /** stream_start zonder bruikbaar antwoord: doorspelen alleen op een geldig bewaard recht. */
  X.streamFailureAllowed = function (signedIn, configured, cacheValid) {
    return !signedIn || !configured || !!cacheValid;
  };
})();
