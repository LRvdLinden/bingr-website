/*
 * Build 209: welkomscherm "Kies je plan" (knop "Kies een plan", zonder prijs en zonder Lifetime) in alle talen. Sleutel = Engels (terugval).
 * Niets overschrijven wat er al staat. Gecontroleerd door tools/check_strings.js.
 */
(function () {
  'use strict';
  var T = {
  "nl": {
    "Choose a plan": "Kies een plan",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "Kies een plan en maak daarna je Bingr-account. Heb je al een account? Log in."
  },
  "ar": {
    "Choose a plan": "اختر خطة",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "اختر خطة ثم أنشئ حساب Bingr الخاص بك. لديك حساب بالفعل؟ سجّل الدخول."
  },
  "de": {
    "Choose a plan": "Plan wählen",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "Wähle einen Plan und erstelle danach dein Bingr-Konto. Schon ein Konto? Melde dich an."
  },
  "es": {
    "Choose a plan": "Elige un plan",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "Elige un plan y luego crea tu cuenta de Bingr. ¿Ya tienes una cuenta? Inicia sesión."
  },
  "fr": {
    "Choose a plan": "Choisir un forfait",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "Choisis un forfait, puis crée ton compte Bingr. Tu as déjà un compte ? Connecte-toi."
  },
  "it": {
    "Choose a plan": "Scegli un piano",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "Scegli un piano e poi crea il tuo account Bingr. Hai già un account? Accedi."
  },
  "pl": {
    "Choose a plan": "Wybierz plan",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "Wybierz plan, a potem załóż konto Bingr. Masz już konto? Zaloguj się."
  },
  "pt": {
    "Choose a plan": "Escolher um plano",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "Escolhe um plano e depois cria a tua conta Bingr. Já tens conta? Inicia sessão."
  },
  "tr": {
    "Choose a plan": "Bir plan seç",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "Bir plan seç, ardından Bingr hesabını oluştur. Zaten hesabın var mı? Giriş yap."
  },
  "zh-Hans": {
    "Choose a plan": "选择方案",
    "Choose a plan, then create your Bingr account. Already have an account? Sign in.": "先选择方案，再创建你的 Bingr 账户。已有账户？请登录。"
  }
  };
  var all = window.BINGR_STRINGS = window.BINGR_STRINGS || {};
  Object.keys(T).forEach(function (lang) {
    var tab = all[lang] = all[lang] || {};
    Object.keys(T[lang]).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(tab, k)) tab[k] = T[lang][k]; });
  });
})();
