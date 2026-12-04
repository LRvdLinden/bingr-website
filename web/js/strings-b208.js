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
    "%@ on %@ is watching %@": "%@ على %@ يشاهد %@",
    "this device": "هذا الجهاز",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "لا يشاهد أي جهاز آخر في حسابك. لا يزال مزوّدك يبلغ بأن الاتصال مشغول (قد يكون حسابًا آخر أو تطبيقًا خارج Bingr).",
    "not available": "غير متاح",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ مشغول. يشغّل Bingr الآن %@ عبر %@."
  },
  "de": {
    "All streams busy": "Alle Streams belegt",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Auf keinem deiner Server ist ein Stream für %@ frei. Was du gerade schaust, läuft einfach weiter.",
    "There is no free stream on any of your servers for %@. Try again later.": "Auf keinem deiner Server ist ein Stream für %@ frei. Versuche es später noch einmal.",
    "busy": "belegt",
    "busy %@/%@": "belegt %@/%@",
    "%@ on %@ is watching %@": "%@ auf %@ schaut %@",
    "this device": "diesem Gerät",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "Kein anderes Gerät deines Kontos schaut gerade. Dein Anbieter meldet die Verbindung trotzdem als belegt (es kann ein anderes Konto oder eine App außerhalb von Bingr sein).",
    "not available": "nicht verfügbar",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ ist belegt. Bingr spielt %@ jetzt über %@ ab."
  },
  "es": {
    "All streams busy": "Todas las transmisiones ocupadas",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "No hay ninguna transmisión libre en tus servidores para %@. Lo que ya estás viendo sigue reproduciéndose.",
    "There is no free stream on any of your servers for %@. Try again later.": "No hay ninguna transmisión libre en tus servidores para %@. Inténtalo de nuevo más tarde.",
    "busy": "ocupado",
    "busy %@/%@": "ocupado %@/%@",
    "%@ on %@ is watching %@": "%@ en %@ está viendo %@",
    "this device": "este dispositivo",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "Ningún otro dispositivo de tu cuenta está viendo nada. Tu proveedor sigue indicando que la conexión está ocupada (puede ser otra cuenta o una app ajena a Bingr).",
    "not available": "no disponible",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ está ocupado. Bingr reproduce ahora %@ a través de %@."
  },
  "fr": {
    "All streams busy": "Tous les flux sont occupés",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Aucun flux n'est libre sur tes serveurs pour %@. Ce que tu regardes déjà continue de jouer.",
    "There is no free stream on any of your servers for %@. Try again later.": "Aucun flux n'est libre sur tes serveurs pour %@. Réessaie plus tard.",
    "busy": "occupé",
    "busy %@/%@": "occupé %@/%@",
    "%@ on %@ is watching %@": "%@ sur %@ regarde %@",
    "this device": "cet appareil",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "Aucun autre appareil de ton compte ne regarde. Ton fournisseur indique pourtant que la connexion est occupée (il peut s'agir d'un autre compte ou d'une app extérieure à Bingr).",
    "not available": "indisponible",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ est occupé. Bingr lit maintenant %@ via %@."
  },
  "it": {
    "All streams busy": "Tutti gli stream occupati",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Nessuno stream è libero sui tuoi server per %@. Quello che stai già guardando continua a essere riprodotto.",
    "There is no free stream on any of your servers for %@. Try again later.": "Nessuno stream è libero sui tuoi server per %@. Riprova più tardi.",
    "busy": "occupato",
    "busy %@/%@": "occupato %@/%@",
    "%@ on %@ is watching %@": "%@ su %@ sta guardando %@",
    "this device": "questo dispositivo",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "Nessun altro dispositivo del tuo account sta guardando. Il tuo provider segnala comunque la connessione come occupata (potrebbe essere un altro account o un'app esterna a Bingr).",
    "not available": "non disponibile",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ è occupato. Bingr ora riproduce %@ tramite %@."
  },
  "nl": {
    "All streams busy": "Alle streams bezet",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Er is op geen van je servers een vrije stream voor %@. Wat je al kijkt, speelt gewoon door.",
    "There is no free stream on any of your servers for %@. Try again later.": "Er is op geen van je servers een vrije stream voor %@. Probeer het later opnieuw.",
    "busy": "bezet",
    "busy %@/%@": "bezet %@/%@",
    "%@ on %@ is watching %@": "%@ op %@ kijkt %@",
    "this device": "dit apparaat",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "Geen ander apparaat van je account kijkt. De provider meldt toch dat de verbinding bezet is (het kan een ander account of een app van buiten Bingr zijn).",
    "not available": "niet beschikbaar",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ is bezet. Bingr speelt %@ nu af via %@."
  },
  "pl": {
    "All streams busy": "Wszystkie strumienie zajęte",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Na żadnym z Twoich serwerów nie ma wolnego strumienia dla: %@. To, co już oglądasz, nadal gra.",
    "There is no free stream on any of your servers for %@. Try again later.": "Na żadnym z Twoich serwerów nie ma wolnego strumienia dla: %@. Spróbuj ponownie później.",
    "busy": "zajęty",
    "busy %@/%@": "zajęty %@/%@",
    "%@ on %@ is watching %@": "%@ na %@ ogląda %@",
    "this device": "to urządzenie",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "Żadne inne urządzenie z Twojego konta nie ogląda. Dostawca nadal zgłasza zajęte połączenie (może to być inne konto lub aplikacja spoza Bingr).",
    "not available": "niedostępny",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ jest zajęty. Bingr odtwarza teraz %@ przez %@."
  },
  "pt": {
    "All streams busy": "Todas as transmissões ocupadas",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Não há nenhuma transmissão livre nos teus servidores para %@. O que já estás a ver continua a reproduzir.",
    "There is no free stream on any of your servers for %@. Try again later.": "Não há nenhuma transmissão livre nos teus servidores para %@. Tenta novamente mais tarde.",
    "busy": "ocupado",
    "busy %@/%@": "ocupado %@/%@",
    "%@ on %@ is watching %@": "%@ em %@ está a ver %@",
    "this device": "este dispositivo",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "Nenhum outro dispositivo da tua conta está a ver. O teu fornecedor continua a indicar a ligação como ocupada (pode ser outra conta ou uma app fora do Bingr).",
    "not available": "indisponível",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ está ocupado. O Bingr está a reproduzir %@ através de %@."
  },
  "tr": {
    "All streams busy": "Tüm yayınlar dolu",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "Sunucularının hiçbirinde %@ için boş yayın yok. Şu an izlediğin yayın oynatılmaya devam eder.",
    "There is no free stream on any of your servers for %@. Try again later.": "Sunucularının hiçbirinde %@ için boş yayın yok. Lütfen daha sonra tekrar dene.",
    "busy": "dolu",
    "busy %@/%@": "dolu %@/%@",
    "%@ on %@ is watching %@": "%@, %@ üzerinde %@ izliyor",
    "this device": "bu cihaz",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "Hesabındaki başka hiçbir cihaz izlemiyor. Sağlayıcın yine de bağlantının dolu olduğunu bildiriyor (başka bir hesap veya Bingr dışındaki bir uygulama olabilir).",
    "not available": "kullanılamıyor",
    "%@ is busy. Bingr is now playing %@ via %@.": "%@ dolu. Bingr şimdi %@ içeriğini %@ üzerinden oynatıyor."
  },
  "zh-Hans": {
    "All streams busy": "所有流均已占满",
    "There is no free stream on any of your servers for %@. What you are already watching keeps playing.": "你的所有服务器上都没有可用于 %@ 的空闲流。你正在观看的内容会继续播放。",
    "There is no free stream on any of your servers for %@. Try again later.": "你的所有服务器上都没有可用于 %@ 的空闲流。请稍后再试。",
    "busy": "已占满",
    "busy %@/%@": "已占用 %@/%@",
    "%@ on %@ is watching %@": "%@ 在 %@ 上观看 %@",
    "this device": "此设备",
    "No other device on your account is watching. Your provider still reports the connection as busy (it may be another account or an app outside Bingr).": "你账户的其他设备均未在观看。但提供商仍显示连接已占满（可能是其他账户或 Bingr 以外的应用）.",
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
