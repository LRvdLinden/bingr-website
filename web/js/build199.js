/*
 * Build 199 (versie 1.1.3): een "Nieuwe aflevering"-tegel in Verder kijken speelt ALTIJD de aflevering waarvoor hij is gemaakt
 * af (vanaf het begin), via de server waar de serie vandaan komt, zonder de actieve server te wisselen. Voorheen was de tegel
 * alleen een link naar de seriepagina. Pure logica zonder DOM (getest in tools/test/build199_test.js); dezelfde regels als
 * Build199Logic.kt (Android) en Build199.swift (Apple).
 *
 * Route: 'play' = rechtstreeks afspelen met de serie en aflevering van de tegel; 'open' = de seriepagina (de tegel heeft
 * geen bruikbare aflevering, de titel is met een pincode vergrendeld of het profiel heeft een leeftijdsgrens, waarvoor de
 * seriepagina de controle doet). Nooit stil niets.
 */
(function () {
  'use strict';
  var B = window.B = window.B || {};
  var P = B.b199 = B.b199 || {};

  /** @returns {'play'|'open'} */
  P.route = function (hasSeries, hasEpisode, locked, ageLimited) {
    return hasSeries && hasEpisode && !locked && !ageLimited ? 'play' : 'open';
  };

  /** De aflevering met dit seizoen en nummer (de eerste bij dubbelen) of null. */
  P.find = function (episodes, season, number) {
    var list = episodes || [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].season === season && list[i].number === number) return list[i];
    return null;
  };
})();
