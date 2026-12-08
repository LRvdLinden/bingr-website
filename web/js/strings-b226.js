/*
 * Build 226: vertalingen van BingrTV (categorie in Live TV en Series, schakelaar in Instellingen). Sleutel = Engels (terugval);
 * hier de andere talen. Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var SW = 'Videos from Bingr in Live TV and Series. Only shown when you have added a server.';
  var T = {
    "ar": { "Series tip: %@": "نصيحة مسلسل: %@", "BingrTV": "BingrTV", "Episode 1": "الحلقة 1", [SW]: "مقاطع فيديو من Bingr في البث المباشر والمسلسلات. تظهر فقط عند إضافة خادم." },
    "de": { "Series tip: %@": "Serientipp: %@", "BingrTV": "BingrTV", "Episode 1": "Folge 1", [SW]: "Videos von Bingr in Live-TV und Serien. Nur sichtbar, wenn du einen Server hinzugefügt hast." },
    "es": { "Series tip: %@": "Recomendación de serie: %@", "BingrTV": "BingrTV", "Episode 1": "Episodio 1", [SW]: "Vídeos de Bingr en TV en directo y Series. Solo se muestran si has añadido un servidor." },
    "fr": { "Series tip: %@": "Conseil série : %@", "BingrTV": "BingrTV", "Episode 1": "Épisode 1", [SW]: "Des vidéos de Bingr dans la TV en direct et les séries. Visible uniquement si tu as ajouté un serveur." },
    "it": { "Series tip: %@": "Serie consigliata: %@", "BingrTV": "BingrTV", "Episode 1": "Episodio 1", [SW]: "Video di Bingr in TV in diretta e Serie. Visibili solo se hai aggiunto un server." },
    "nl": { "Series tip: %@": "Serietip: %@", "BingrTV": "BingrTV", "Episode 1": "Aflevering 1", [SW]: "Video's van Bingr in Live TV en Series. Alleen zichtbaar als je een server hebt toegevoegd." },
    "pl": { "Series tip: %@": "Polecany serial: %@", "BingrTV": "BingrTV", "Episode 1": "Odcinek 1", [SW]: "Filmy od Bingr w Telewizji na żywo i Serialach. Widoczne tylko po dodaniu serwera." },
    "pt": { "Series tip: %@": "Dica de série: %@", "BingrTV": "BingrTV", "Episode 1": "Episódio 1", [SW]: "Vídeos da Bingr na TV em direto e Séries. Só aparecem se tiveres adicionado um servidor." },
    "tr": { "Series tip: %@": "Dizi önerisi: %@", "BingrTV": "BingrTV", "Episode 1": "Bölüm 1", [SW]: "Bingr'den videolar Canlı TV ve Dizilerde. Yalnızca bir sunucu eklediğinde görünür." },
    "zh-Hans": { "Series tip: %@": "剧集推荐：%@", "BingrTV": "BingrTV", "Episode 1": "第 1 集", [SW]: "Bingr 的视频，显示在直播电视和剧集中。仅在你添加服务器后显示。" }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
