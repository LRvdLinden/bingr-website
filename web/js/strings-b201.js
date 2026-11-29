/*
 * Build 201: vertalingen voor het scherm Verbinding vereist (alle talen). Sleutel = Engels (terugval); hier de andere talen.
 * Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var T = {
  "ar": {
    "Connection required": "الاتصال مطلوب",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "تعذّر على Bingr التحقق من حسابك لفترة، لذا توقفت المشاهدة مؤقتًا. اتصل بالإنترنت وحاول مرة أخرى. خوادمك وقوائمك وملفاتك الشخصية وإعداداتك محفوظة."
  },
  "de": {
    "Connection required": "Verbindung erforderlich",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "Bingr konnte dein Konto eine Zeit lang nicht prüfen, deshalb ist das Ansehen pausiert. Stelle eine Internetverbindung her und versuche es erneut. Deine Server, Listen, Profile und Einstellungen sind gespeichert."
  },
  "es": {
    "Connection required": "Se requiere conexión",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "Bingr no ha podido comprobar tu cuenta durante un tiempo, así que la reproducción está en pausa. Conéctate a Internet e inténtalo de nuevo. Tus servidores, listas, perfiles y ajustes se han guardado."
  },
  "fr": {
    "Connection required": "Connexion requise",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "Bingr n’a pas pu vérifier ton compte pendant un moment, la lecture est donc suspendue. Connecte-toi à Internet et réessaie. Tes serveurs, listes, profils et réglages sont conservés."
  },
  "it": {
    "Connection required": "Connessione richiesta",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "Bingr non è riuscito a verificare il tuo account per un po’, quindi la visione è in pausa. Connettiti a Internet e riprova. I tuoi server, elenchi, profili e impostazioni sono salvati."
  },
  "nl": {
    "Connection required": "Verbinding vereist",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "Bingr kon je account een tijdje niet controleren, dus kijken is gepauzeerd. Maak verbinding met internet en probeer het opnieuw. Je servers, lijsten, profielen en instellingen zijn bewaard."
  },
  "pl": {
    "Connection required": "Wymagane połączenie",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "Bingr przez pewien czas nie mógł sprawdzić Twojego konta, więc oglądanie jest wstrzymane. Połącz się z internetem i spróbuj ponownie. Twoje serwery, listy, profile i ustawienia zostały zachowane."
  },
  "pt": {
    "Connection required": "Ligação necessária",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "O Bingr não conseguiu verificar a sua conta durante algum tempo, por isso a reprodução está em pausa. Ligue-se à Internet e tente novamente. Os seus servidores, listas, perfis e definições foram guardados."
  },
  "tr": {
    "Connection required": "Bağlantı gerekli",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "Bingr bir süredir hesabını kontrol edemedi, bu yüzden izleme duraklatıldı. İnternete bağlan ve tekrar dene. Sunucuların, listelerin, profillerin ve ayarların kaydedildi."
  },
  "zh-Hans": {
    "Connection required": "需要连接网络",
    "Bingr could not check your account for a while, so watching is paused. Connect to the internet and try again. Your servers, lists, profiles and settings are saved.": "Bingr 暂时无法验证你的账户，因此已暂停观看。请连接互联网后重试。你的服务器、列表、个人资料和设置都已保留。"
  }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
