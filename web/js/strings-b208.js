/*
 * Build 208: vertalingen van de melding "Alle streams bezet" en de banner bij een bezette server (alle talen). Sleutel = Engels (terugval);
 * hier de andere talen. Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var T = {
  "ar": {
    "All streams busy": "كل البثوث مشغولة",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "لا يوجد بث متاح على أي من خوادمك لـ %@. ما تشاهده الآن يستمر في التشغيل.",
    "There is no free stream on any of your servers for %@. Try again later.": "لا يوجد بث متاح على أي من خوادمك لـ %@. حاول مرة أخرى لاحقًا.",
    "busy": "مشغول",
    "busy %@/%@": "مشغول %@/%@",
    "not available": "غير متاح",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ مشغول. يشغّل Bingr الآن %@ عبر %@."
  },
  "de": {
    "All streams busy": "Alle Streams belegt",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Auf keinem deiner Server ist ein Stream für %@ frei. Was du gerade schaust, läuft einfach weiter.",
    "There is no free stream on any of your servers for %@. Try again later.": "Auf keinem deiner Server ist ein Stream für %@ frei. Versuche es später noch einmal.",
    "busy": "belegt",
    "busy %@/%@": "belegt %@/%@",
    "not available": "nicht verfügbar",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ ist belegt. Bingr spielt %@ jetzt über %@ ab."
  },
  "es": {
    "All streams busy": "Todas las transmisiones ocupadas",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "No hay ninguna transmisión libre en tus servidores para %@. Lo que ya estás viendo sigue reproduciéndose.",
    "There is no free stream on any of your servers for %@. Try again later.": "No hay ninguna transmisión libre en tus servidores para %@. Inténtalo de nuevo más tarde.",
    "busy": "ocupado",
    "busy %@/%@": "ocupado %@/%@",
    "not available": "no disponible",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ está ocupado. Bingr reproduce ahora %@ a través de %@."
  },
  "fr": {
    "All streams busy": "Tous les flux sont occupés",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Aucun flux n'est libre sur tes serveurs pour %@. Ce que tu regardes déjà continue de jouer.",
    "There is no free stream on any of your servers for %@. Try again later.": "Aucun flux n'est libre sur tes serveurs pour %@. Réessaie plus tard.",
    "busy": "occupé",
    "busy %@/%@": "occupé %@/%@",
    "not available": "indisponible",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ est occupé. Bingr lit maintenant %@ via %@."
  },
  "it": {
    "All streams busy": "Tutti gli stream occupati",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Nessuno stream è libero sui tuoi server per %@. Quello che stai già guardando continua a essere riprodotto.",
    "There is no free stream on any of your servers for %@. Try again later.": "Nessuno stream è libero sui tuoi server per %@. Riprova più tardi.",
    "busy": "occupato",
    "busy %@/%@": "occupato %@/%@",
    "not available": "non disponibile",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ è occupato. Bingr ora riproduce %@ tramite %@."
  },
  "nl": {
    "All streams busy": "Alle streams bezet",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Er is op geen van je servers een vrije stream voor %@. Wat je al kijkt, speelt gewoon door.",
    "There is no free stream on any of your servers for %@. Try again later.": "Er is op geen van je servers een vrije stream voor %@. Probeer het later opnieuw.",
    "busy": "bezet",
    "busy %@/%@": "bezet %@/%@",
    "not available": "niet beschikbaar",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ is bezet. Bingr speelt %@ nu af via %@."
  },
  "pl": {
    "All streams busy": "Wszystkie strumienie zajęte",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Na żadnym z Twoich serwerów nie ma wolnego strumienia dla: %@. To, co już oglądasz, nadal gra.",
    "There is no free stream on any of your servers for %@. Try again later.": "Na żadnym z Twoich serwerów nie ma wolnego strumienia dla: %@. Spróbuj ponownie później.",
    "busy": "zajęty",
    "busy %@/%@": "zajęty %@/%@",
    "not available": "niedostępny",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ jest zajęty. Bingr odtwarza teraz %@ przez %@."
  },
  "pt": {
    "All streams busy": "Todas as transmissões ocupadas",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Não há nenhuma transmissão livre nos teus servidores para %@. O que já estás a ver continua a reproduzir.",
    "There is no free stream on any of your servers for %@. Try again later.": "Não há nenhuma transmissão livre nos teus servidores para %@. Tenta novamente mais tarde.",
    "busy": "ocupado",
    "busy %@/%@": "ocupado %@/%@",
    "not available": "indisponível",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ está ocupado. O Bingr está a reproduzir %@ através de %@."
  },
  "tr": {
    "All streams busy": "Tüm yayınlar dolu",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Sunucularının hiçbirinde %@ için boş yayın yok. Şu an izlediğin yayın oynatılmaya devam eder.",
    "There is no free stream on any of your servers for %@. Try again later.": "Sunucularının hiçbirinde %@ için boş yayın yok. Lütfen daha sonra tekrar dene.",
    "busy": "dolu",
    "busy %@/%@": "dolu %@/%@",
    "not available": "kullanılamıyor",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ dolu. Bingr şimdi %@ içeriğini %@ üzerinden oynatıyor."
  },
  "zh-Hans": {
    "All streams busy": "所有流均已占满",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "你的所有服务器上都没有可用于 %@ 的空闲流。你正在观看的内容会继续播放。",
    "There is no free stream on any of your servers for %@. Try again later.": "你的所有服务器上都没有可用于 %@ 的空闲流。请稍后再试。",
    "busy": "已占满",
    "busy %@/%@": "已占用 %@/%@",
    "not available": "不可用",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ 已占满。Bingr 现在播放 %@(服务器:%@)。"
  }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
