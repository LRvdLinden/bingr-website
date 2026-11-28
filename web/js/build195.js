/*
 * Build 195, pure logica (zonder DOM, getest met node): "Nieuwe aflevering" in Verder kijken.
 * Een serie in Mijn lijst waarvan je minstens één aflevering hebt gezien en waarbij je bij bent (alle afleveringen vóór de
 * nieuwe, tot en met het laatst gekeken seizoen, zijn gezien), komt met de nieuwe aflevering als volgende in Verder kijken.
 * Seizoen 0 (specials) telt niet mee. De nieuwe aflevering moet in de serie-informatie van de server staan.
 */
(function (root) {
  'use strict';
  var B = root.B = root.B || {};
  var P = B.b195 = {};

  function num(v) { var n = parseInt(v, 10); return isFinite(n) ? n : 0; }

  /** Afleveringen van seizoen 1 en hoger, op volgorde (seizoen, nummer), zonder dubbele (zelfde seizoen en nummer). */
  P.ordered = function (episodes) {
    var seen = Object.create(null), out = [];
    (episodes || []).forEach(function (e) {
      if (!e) return;
      var s = num(e.season), n = num(e.number);
      if (s < 1) return;
      var k = s + '-' + n;
      if (n > 0 && seen[k]) return;
      if (n > 0) seen[k] = 1;
      out.push(e);
    });
    out.sort(function (a, b) { return num(a.season) - num(b.season) || num(a.number) - num(b.number); });
    return out;
  };

  /**
   * episodes: afleveringen van de serie; watched(ep): is die gezien (profiel, Trakt).
   * Gelijk aan Build195.swift (Apple): bij = alles vóór de laatst geziene gewone aflevering is gezien; de tegel is de
   * aflevering direct na de laatst geziene (op seizoen en nummer). Niets gekeken, niet bij of niets nieuws: null.
   */
  P.next = function (episodes, watched) {
    var eps = P.ordered(episodes), last = -1, i;
    for (i = 0; i < eps.length; i++) if (watched(eps[i])) last = i;
    if (last < 0) return null;
    for (i = 0; i < last; i++) if (!watched(eps[i])) return null;
    return last + 1 < eps.length ? eps[last + 1] : null;
  };

  /** Label: "Nieuwe aflevering S2E5" (nl) of "New episode S2E5", zoals de Apple-apps (S1E5). */
  P.label = function (ep, lang) {
    return (lang === 'nl' ? 'Nieuwe aflevering' : 'New episode') + ' S' + num(ep.season) + 'E' + num(ep.number);
  };

  /** Weggehaald: bewaard als "seizoen-nummer" per serie; alleen een nieuwere aflevering brengt de tegel terug. */
  P.dismissKey = function (ep) { return num(ep.season) + '-' + num(ep.number); };
  P.isDismissed = function (ep, dismissed) {
    var d = /^(\d+)-(\d+)$/.exec(String(dismissed || ''));
    if (!d) return false;
    var ds = num(d[1]), dn = num(d[2]), s = num(ep.season), n = num(ep.number);
    return s < ds || (s === ds && n <= dn);
  };

  /**
   * candidates = [{key, series, ep}], dismissed = {serieSleutel: "s-n"}, hasProgress(serieSleutel): serie staat al in
   * Verder kijken (halve aflevering wint). Zonder dubbele series.
   */
  P.entries = function (candidates, dismissed, hasProgress) {
    var seen = Object.create(null), out = [];
    (candidates || []).forEach(function (c) {
      if (!c || !c.ep || seen[c.key]) return;
      if (hasProgress && hasProgress(c.key)) return;
      if (dismissed && P.isDismissed(c.ep, dismissed[c.key])) return;
      seen[c.key] = 1;
      out.push(c);
    });
    return out;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof window !== 'undefined' ? window : globalThis);
