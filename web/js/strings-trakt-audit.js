/*
 * Trakt-audit: meldingen als Trakt niet meedoet (alle talen). Sleutel = Engels (terugval); hier de andere talen.
 * Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var T = {
    "ar": {
      "Trakt: title not found, not synced": "Trakt: لم يتم العثور على العنوان، لن تتم المزامنة",
      "Trakt: not synced (only the main profile syncs)": "Trakt: لا تتم المزامنة (الملف الرئيسي فقط يزامن)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt: لا تتم المزامنة (يتطلب Bingr Lifetime)",
      "Trakt: not synced (turned off in Settings)": "Trakt: لا تتم المزامنة (متوقف في الإعدادات)"
    },
    "de": {
      "Trakt: title not found, not synced": "Trakt: Titel nicht gefunden, nicht synchronisiert",
      "Trakt: not synced (only the main profile syncs)": "Trakt: nicht synchronisiert (nur das Hauptprofil synchronisiert)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt: nicht synchronisiert (erfordert Bingr Lifetime)",
      "Trakt: not synced (turned off in Settings)": "Trakt: nicht synchronisiert (in den Einstellungen ausgeschaltet)"
    },
    "es": {
      "Trakt: title not found, not synced": "Trakt: título no encontrado, no se sincroniza",
      "Trakt: not synced (only the main profile syncs)": "Trakt: no sincronizado (solo el perfil principal sincroniza)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt: no sincronizado (requiere Bingr Lifetime)",
      "Trakt: not synced (turned off in Settings)": "Trakt: no sincronizado (desactivado en Ajustes)"
    },
    "fr": {
      "Trakt: title not found, not synced": "Trakt : titre introuvable, non synchronisé",
      "Trakt: not synced (only the main profile syncs)": "Trakt : non synchronisé (seul le profil principal synchronise)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt : non synchronisé (nécessite Bingr Lifetime)",
      "Trakt: not synced (turned off in Settings)": "Trakt : non synchronisé (désactivé dans les Réglages)"
    },
    "it": {
      "Trakt: title not found, not synced": "Trakt: titolo non trovato, non sincronizzato",
      "Trakt: not synced (only the main profile syncs)": "Trakt: non sincronizzato (solo il profilo principale sincronizza)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt: non sincronizzato (richiede Bingr Lifetime)",
      "Trakt: not synced (turned off in Settings)": "Trakt: non sincronizzato (disattivato nelle Impostazioni)"
    },
    "nl": {
      "Trakt: title not found, not synced": "Trakt: titel niet gevonden, wordt niet bijgehouden",
      "Trakt: not synced (only the main profile syncs)": "Trakt: niet gesynchroniseerd (alleen het hoofdprofiel synchroniseert)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt: niet gesynchroniseerd (vereist Bingr Lifetime)",
      "Trakt: not synced (turned off in Settings)": "Trakt: niet gesynchroniseerd (uitgezet in Instellingen)"
    },
    "pl": {
      "Trakt: title not found, not synced": "Trakt: nie znaleziono tytułu, brak synchronizacji",
      "Trakt: not synced (only the main profile syncs)": "Trakt: brak synchronizacji (synchronizuje tylko profil główny)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt: brak synchronizacji (wymaga Bingr Lifetime)",
      "Trakt: not synced (turned off in Settings)": "Trakt: brak synchronizacji (wyłączone w Ustawieniach)"
    },
    "pt": {
      "Trakt: title not found, not synced": "Trakt: título não encontrado, não sincronizado",
      "Trakt: not synced (only the main profile syncs)": "Trakt: não sincronizado (só o perfil principal sincroniza)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt: não sincronizado (requer o Bingr Lifetime)",
      "Trakt: not synced (turned off in Settings)": "Trakt: não sincronizado (desativado nas Definições)"
    },
    "tr": {
      "Trakt: title not found, not synced": "Trakt: başlık bulunamadı, senkronize edilmiyor",
      "Trakt: not synced (only the main profile syncs)": "Trakt: senkronize edilmiyor (yalnızca ana profil senkronize eder)",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt: senkronize edilmiyor (Bingr Lifetime gerekir)",
      "Trakt: not synced (turned off in Settings)": "Trakt: senkronize edilmiyor (Ayarlar'da kapalı)"
    },
    "zh-Hans": {
      "Trakt: title not found, not synced": "Trakt：未找到该标题，不会同步",
      "Trakt: not synced (only the main profile syncs)": "Trakt：未同步（仅主个人资料会同步）",
      "Trakt: not synced (needs Bingr Lifetime)": "Trakt：未同步（需要 Bingr Lifetime）",
      "Trakt: not synced (turned off in Settings)": "Trakt：未同步（已在设置中关闭）"
    }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
