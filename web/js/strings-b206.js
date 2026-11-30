/*
 * Build 206: vertaling van de melding "Opnieuw koppelen met Trakt" (alle talen). Sleutel = Engels (terugval); hier de andere
 * talen. Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var T = {
  "ar": {
    "Link with Trakt again": "اربط حسابك بـ Trakt مرة أخرى"
  },
  "de": {
    "Link with Trakt again": "Erneut mit Trakt verknüpfen"
  },
  "es": {
    "Link with Trakt again": "Vincular con Trakt de nuevo"
  },
  "fr": {
    "Link with Trakt again": "Associer à nouveau avec Trakt"
  },
  "it": {
    "Link with Trakt again": "Collega di nuovo Trakt"
  },
  "nl": {
    "Link with Trakt again": "Opnieuw koppelen met Trakt"
  },
  "pl": {
    "Link with Trakt again": "Połącz ponownie z Trakt"
  },
  "pt": {
    "Link with Trakt again": "Associar ao Trakt novamente"
  },
  "tr": {
    "Link with Trakt again": "Trakt ile yeniden eşleştir"
  },
  "zh-Hans": {
    "Link with Trakt again": "重新关联 Trakt"
  }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
