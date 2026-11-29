/*
 * Build 197: menuknop en weergave van de tv-gids. Sleutel = Engels (terugval); hier de andere talen.
 * Niets overschrijven wat er al staat.
 */
(function () {
  'use strict';
  var T = {
    "ar": {
      "Menu": "القائمة",
      "Grid": "شبكة",
      "List": "قائمة",
      "Layout": "العرض"
    },
    "de": {
      "Menu": "Menü",
      "Grid": "Raster",
      "List": "Liste",
      "Layout": "Ansicht"
    },
    "es": {
      "Menu": "Menú",
      "Grid": "Cuadrícula",
      "List": "Lista",
      "Layout": "Vista"
    },
    "fr": {
      "Menu": "Menu",
      "Grid": "Grille",
      "List": "Liste",
      "Layout": "Affichage"
    },
    "it": {
      "Menu": "Menu",
      "Grid": "Griglia",
      "List": "Elenco",
      "Layout": "Vista"
    },
    "nl": {
      "Menu": "Menu",
      "Grid": "Raster",
      "List": "Lijst",
      "Layout": "Weergave"
    },
    "pl": {
      "Menu": "Menu",
      "Grid": "Siatka",
      "List": "Lista",
      "Layout": "Widok"
    },
    "pt": {
      "Menu": "Menu",
      "Grid": "Grelha",
      "List": "Lista",
      "Layout": "Vista"
    },
    "tr": {
      "Menu": "Menü",
      "Grid": "Izgara",
      "List": "Liste",
      "Layout": "Görünüm"
    },
    "zh-Hans": {
      "Menu": "菜单",
      "Grid": "网格",
      "List": "列表",
      "Layout": "视图"
    }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
