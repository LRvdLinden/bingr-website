/*
 * Build 200 (versie 1.1.3): "Bekeken" klopt altijd met wat er nu bestaat. Een serie is alleen bekeken als alle reguliere
 * afleveringen (seizoen 1+, specials tellen niet) die nu bestaan bekeken zijn; de bewaarde w:s:-sleutel ("ooit helemaal
 * gezien") of Trakt telt alleen zolang er geen bekende, onbekeken reguliere aflevering is. Komt er een nieuwe aflevering
 * bij, dan verdwijnt het vinkje en komt de teller "N BEKEKEN" terug. Zijn de afleveringen nog niet bekend, dan blijft de
 * bewaarde sleutel gelden. Pure logica (getest in tools/test/build200_test.js); dezelfde regels als Build200Logic.kt
 * (Android) en Build200.swift (Apple). Bekeken over servers: zie watchkeys.js (jaar 0 aan een kant) en sync.js (yearHook).
 */
(function () {
  'use strict';
  var B = window.B = window.B || {};
  var P = B.b200 = B.b200 || {};

  /** Alleen reguliere afleveringen (seizoen 1+) tellen. */
  P.isRegular = function (season) { return season > 0; };

  /**
   * stored: staat de serie als helemaal gezien opgeslagen (w:s:, Trakt); episodes: [{season, number}] van de nu bekende
   * afleveringen (leeg = nog niet bekend); watched(ep) → bool.
   */
  P.seriesWatched = function (stored, episodes, watched) {
    if (!stored) return false;
    var regular = (episodes || []).filter(function (e) { return e && P.isRegular(e.season); });
    if (!regular.length) return true;
    for (var i = 0; i < regular.length; i++) if (!watched(regular[i])) return false;
    return true;
  };

  /** Status van een seizoen in de seizoenkeuze: 'all' (alles bekeken), 'partial' (N van M) of 'none' (nog niet gekeken). */
  P.seasonState = function (watched, total) {
    if (total > 0 && watched >= total) return 'all';
    return watched > 0 ? 'partial' : 'none';
  };
})();
