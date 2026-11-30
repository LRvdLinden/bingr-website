/*
 * Build 206: vertalingen van "Opnieuw koppelen met Trakt" en de beoordelingen van Trakt (alle talen). Sleutel = Engels (terugval); hier de andere
 * talen. Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var T = {
  "ar": {
    "Link with Trakt again": "اربط حسابك بـ Trakt مرة أخرى",
    "Ratings on Trakt": "التقييمات على Trakt",
    "%@ votes": "%@ صوت",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "التقييمات من Trakt وTMDB وIMDb وMetacritic وRotten Tomatoes."
  },
  "de": {
    "Link with Trakt again": "Erneut mit Trakt verknüpfen",
    "Ratings on Trakt": "Bewertungen auf Trakt",
    "%@ votes": "%@ Stimmen",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "Bewertungen von Trakt, TMDB, IMDb, Metacritic und Rotten Tomatoes."
  },
  "es": {
    "Link with Trakt again": "Vincular con Trakt de nuevo",
    "Ratings on Trakt": "Valoraciones en Trakt",
    "%@ votes": "%@ votos",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "Puntuaciones de Trakt, TMDB, IMDb, Metacritic y Rotten Tomatoes."
  },
  "fr": {
    "Link with Trakt again": "Associer à nouveau avec Trakt",
    "Ratings on Trakt": "Notes sur Trakt",
    "%@ votes": "%@ votes",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "Notes de Trakt, TMDB, IMDb, Metacritic et Rotten Tomatoes."
  },
  "it": {
    "Link with Trakt again": "Collega di nuovo Trakt",
    "Ratings on Trakt": "Valutazioni su Trakt",
    "%@ votes": "%@ voti",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "Punteggi di Trakt, TMDB, IMDb, Metacritic e Rotten Tomatoes."
  },
  "nl": {
    "Link with Trakt again": "Opnieuw koppelen met Trakt",
    "Ratings on Trakt": "Beoordelingen op Trakt",
    "%@ votes": "%@ stemmen",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "Scores van Trakt, TMDB, IMDb, Metacritic en Rotten Tomatoes."
  },
  "pl": {
    "Link with Trakt again": "Połącz ponownie z Trakt",
    "Ratings on Trakt": "Oceny na Trakt",
    "%@ votes": "Głosy: %@",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "Oceny z Trakt, TMDB, IMDb, Metacritic i Rotten Tomatoes."
  },
  "pt": {
    "Link with Trakt again": "Associar ao Trakt novamente",
    "Ratings on Trakt": "Avaliações no Trakt",
    "%@ votes": "%@ votos",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "Pontuações do Trakt, TMDB, IMDb, Metacritic e Rotten Tomatoes."
  },
  "tr": {
    "Link with Trakt again": "Trakt ile yeniden eşleştir",
    "Ratings on Trakt": "Trakt'taki puanlar",
    "%@ votes": "%@ oy",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "Trakt, TMDB, IMDb, Metacritic ve Rotten Tomatoes puanları."
  },
  "zh-Hans": {
    "Link with Trakt again": "重新关联 Trakt",
    "Ratings on Trakt": "Trakt 上的评分",
    "%@ votes": "%@ 票",
    "Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.": "评分来自 Trakt、TMDB、IMDb、Metacritic 和 Rotten Tomatoes。"
  }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
