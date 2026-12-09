/*
 * Build 228: vertalingen van het label van een BingrTV-aflevering ("Seizoen 1 · Aflevering 2"). Sleutel = Engels (terugval);
 * hier de andere talen. Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var K = 'Season %d · Episode %d';
  var T = {
    "ar": "الموسم %d · الحلقة %d",
    "de": "Staffel %d · Folge %d",
    "es": "Temporada %d · Episodio %d",
    "fr": "Saison %d · Épisode %d",
    "it": "Stagione %d · Episodio %d",
    "nl": "Seizoen %d · Aflevering %d",
    "pl": "Sezon %d · Odcinek %d",
    "pt": "Temporada %d · Episódio %d",
    "tr": "Sezon %d · Bölüm %d",
    "zh-Hans": "第 %d 季 · 第 %d 集"
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    if (!Object.prototype.hasOwnProperty.call(tab, K)) tab[K] = T[lang];
  });
})();
