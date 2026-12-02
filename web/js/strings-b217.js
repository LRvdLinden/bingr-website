/*
 * Build 217: vertalingen van het genrefilter (menu Genre naast Sorteren). Sleutel = Engels (terugval); hier de andere talen.
 * Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var T = {
    "ar": { "Clear filter": "مسح التصفية", "No genres found yet.": "لم يتم العثور على أنواع بعد.", "No titles match these genres.": "لا توجد عناوين تطابق هذه الأنواع." },
    "de": { "Clear filter": "Filter löschen", "No genres found yet.": "Noch keine Genres gefunden.", "No titles match these genres.": "Keine Titel passen zu diesen Genres." },
    "es": { "Clear filter": "Quitar filtro", "No genres found yet.": "Aún no se han encontrado géneros.", "No titles match these genres.": "Ningún título coincide con estos géneros." },
    "fr": { "Clear filter": "Effacer le filtre", "No genres found yet.": "Aucun genre trouvé pour l'instant.", "No titles match these genres.": "Aucun titre ne correspond à ces genres." },
    "it": { "Clear filter": "Rimuovi filtro", "No genres found yet.": "Nessun genere trovato per ora.", "No titles match these genres.": "Nessun titolo corrisponde a questi generi." },
    "nl": { "Clear filter": "Wis filter", "No genres found yet.": "Nog geen genres gevonden.", "No titles match these genres.": "Geen titels met deze genres." },
    "pl": { "Clear filter": "Wyczyść filtr", "No genres found yet.": "Nie znaleziono jeszcze gatunków.", "No titles match these genres.": "Brak tytułów pasujących do tych gatunków." },
    "pt": { "Clear filter": "Limpar filtro", "No genres found yet.": "Ainda não foram encontrados géneros.", "No titles match these genres.": "Nenhum título corresponde a estes géneros." },
    "tr": { "Clear filter": "Filtreyi temizle", "No genres found yet.": "Henüz tür bulunamadı.", "No titles match these genres.": "Bu türlere uyan başlık yok." },
    "zh-Hans": { "Clear filter": "清除筛选", "No genres found yet.": "暂未找到类型。", "No titles match these genres.": "没有符合这些类型的内容。" }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
