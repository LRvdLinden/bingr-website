/*
 * Build 206: vertaling van de melding "Opnieuw koppelen met Trakt" (alle talen). Sleutel = Engels (terugval); hier de andere
 * talen. Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var T = {
  "ar": {
    "Reconnect with Trakt": "أعد الربط مع Trakt"
  },
  "de": {
    "Reconnect with Trakt": "Erneut mit Trakt verbinden"
  },
  "es": {
    "Reconnect with Trakt": "Vuelve a vincular con Trakt"
  },
  "fr": {
    "Reconnect with Trakt": "Reconnecter avec Trakt"
  },
  "it": {
    "Reconnect with Trakt": "Collega di nuovo Trakt"
  },
  "nl": {
    "Reconnect with Trakt": "Opnieuw koppelen met Trakt"
  },
  "pl": {
    "Reconnect with Trakt": "Połącz ponownie z Trakt"
  },
  "pt": {
    "Reconnect with Trakt": "Voltar a ligar ao Trakt"
  },
  "tr": {
    "Reconnect with Trakt": "Trakt ile yeniden bağlan"
  },
  "zh-Hans": {
    "Reconnect with Trakt": "重新关联 Trakt"
  }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
