/*
 * Build 196: banner "Nieuwe aflevering(en)" op de cover. Sleutel = Engels (terugval); hier de andere talen.
 * Niets overschrijven wat er al staat.
 */
(function () {
  'use strict';
  var T = {
    "ar": {
      "New episode": "حلقة جديدة",
      "New episodes": "حلقات جديدة"
    },
    "de": {
      "New episode": "Neue Folge",
      "New episodes": "Neue Folgen"
    },
    "es": {
      "New episode": "Nuevo episodio",
      "New episodes": "Nuevos episodios"
    },
    "fr": {
      "New episode": "Nouvel épisode",
      "New episodes": "Nouveaux épisodes"
    },
    "it": {
      "New episode": "Nuovo episodio",
      "New episodes": "Nuovi episodi"
    },
    "nl": {
      "New episode": "Nieuwe aflevering",
      "New episodes": "Nieuwe afleveringen"
    },
    "pl": {
      "New episode": "Nowy odcinek",
      "New episodes": "Nowe odcinki"
    },
    "pt": {
      "New episode": "Novo episódio",
      "New episodes": "Novos episódios"
    },
    "tr": {
      "New episode": "Yeni bölüm",
      "New episodes": "Yeni bölümler"
    },
    "zh-Hans": {
      "New episode": "新剧集",
      "New episodes": "新剧集"
    }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
