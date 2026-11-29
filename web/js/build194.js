/*
 * Build 194, pure logica (zonder DOM, getest met node): de ingebouwde categorie "Terugkijken" in Live TV en de tv-gids.
 * Alle zenders met terugkijken (catchupDays > 0) van de servers die de speler laadt, actieve server eerst, zonder dubbele
 * (zelfde zender op twee servers = één, de eerste telt; dezelfde sleutel als bij Favorieten en Recent).
 */
(function (root) {
  'use strict';
  var B = root.B = root.B || {};
  var P = B.b194 = {};

  /** Sleutel van de groep in de categoriekeuze (de andere ingebouwde groepen: @fav @recent *). */
  P.KEY = '@catchup';

  /**
   * lists: lijsten met zenders, de actieve server eerst. keyOf(ch): sleutel voor "dezelfde zender" (standaard de naam).
   * Geeft de zenders met terugkijken, op volgorde van de lijsten, zonder dubbele.
   */
  P.channels = function (lists, keyOf) {
    keyOf = keyOf || function (c) { return String((c && (c.name || c.title)) || '').trim().toLowerCase(); };
    var seen = Object.create(null), out = [];
    (lists || []).forEach(function (list) {
      (list || []).forEach(function (c) {
        if (!c || !(c.catchupDays > 0)) return;
        var k = keyOf(c);
        if (k) { if (seen[k]) return; seen[k] = 1; }
        out.push(c);
      });
    });
    return out;
  };

  // MARK: tweeling-koppeling (zelfde zender zonder terugkijken <-> dezelfde zender mét terugkijken, op dezelfde server)

  var CU = '(catch[\\s-]?up|terugkijk\\w*|replay|timeshift)';
  var TAG = new RegExp('[\\[\\(\\{][^\\]\\)\\}]*' + CU + '[^\\]\\)\\}]*[\\]\\)\\}]', 'gi');
  var PART = new RegExp(CU, 'i');
  var TOKENS = /\b(uhd|fhd|hd|sd|4k|hevc|h265|raw)\b/gi;
  /** Minimale lengte van een genormaliseerde naam (gelijk aan de Apple- en Android-apps). */
  P.MIN_NAME = 3;
  /**
   * Genormaliseerde zendernaam, gelijk aan de Apple- en Android-apps: kleine letters, zonder accenten, tags tussen []
   * () {} en delen tussen | met catch-up/catchup/catch up/terugkijken/replay/timeshift weg, losse woorden
   * HD/UHD/FHD/SD/4K/HEVC/H265/RAW weg, alleen letters en cijfers.
   */
  P.normName = function (name) {
    var s = String(name == null ? '' : name);
    try { s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* oudere omgeving */ }
    s = s.replace(TAG, ' ');
    if (s.indexOf('|') >= 0) s = s.split('|').filter(function (x) { return !PART.test(x); }).join(' ');
    return s.toLowerCase().replace(TOKENS, ' ').replace(/[^a-z0-9]+/g, '');
  };
  function epgKey(c) { var e = c && c.epgID; return e == null || e === '' ? '' : String(e).trim().toLowerCase(); }

  /** Index van de zenders met terugkijken van ÉÉN server: { epg: {sleutel: [zenders]}, name: {...} }. */
  P.twinIndex = function (channels) {
    var idx = { epg: Object.create(null), name: Object.create(null) };
    (channels || []).forEach(function (c) {
      if (!c || !(c.catchupDays > 0)) return;
      var e = epgKey(c), n = P.normName(c.name || c.title);
      if (e) (idx.epg[e] = idx.epg[e] || []).push(c);
      if (n.length >= P.MIN_NAME) (idx.name[n] = idx.name[n] || []).push(c);
    });
    return idx;
  };

  function sole(list, ch) {
    var ids = Object.create(null), out = [];
    (list || []).forEach(function (c) { if (c.id !== ch.id && !ids[c.id]) { ids[c.id] = 1; out.push(c); } });
    return out;
  }
  /**
   * De zender mét terugkijken die dezelfde zender is als `ch` (zonder terugkijken), uit dezelfde server: eerst hetzelfde
   * epg-id, anders dezelfde genormaliseerde naam. Twee of meer kandidaten (bij het epg-id: niet eenduidig, dan ook geen
   * terugval op de naam) of niets = null. Een zender die zelf terugkijken heeft, heeft geen tweeling nodig.
   */
  P.twin = function (ch, idx) {
    if (!ch || ch.catchupDays > 0 || !idx) return null;
    var e = epgKey(ch);
    if (e && idx.epg[e]) { var a = sole(idx.epg[e], ch); return a.length === 1 ? a[0] : null; }
    var n = P.normName(ch.name || ch.title);
    if (n.length >= P.MIN_NAME && idx.name[n]) { var b = sole(idx.name[n], ch); return b.length === 1 ? b[0] : null; }
    return null;
  };

  // MARK: spoelen bij terugkijken (stream zonder bekende duur: de programmalengte is de duur, spoelen bouwt de URL opnieuw)

  /** Marge (seconden) voor het einde van het programma waar een nieuwe start nog zin heeft. */
  P.SEEK_MARGIN = 5;

  /** Duur (seconden) van een terugkijkstream zonder bekende duur: de programmalengte, bij een lopend programma tot nu. */
  P.catchupDuration = function (p, now) {
    if (!p || !(p.end > p.start)) return 0;
    var end = Math.min(p.end, now == null ? Date.now() : now);
    return Math.max(0, (end - p.start) / 1000);
  };

  /**
   * Is de duur die de speler meldt bruikbaar? Groter dan 0 en, bij een bekende programmalengte, minstens de helft daarvan
   * (een groeiende buffer-duur van een timeshift-stream telt niet): anders geldt de programmalengte.
   */
  P.durationKnown = function (engineDuration, programLength) {
    var d = +engineDuration;
    if (!(d > 0) || !isFinite(d)) return false;
    return !(programLength > 0) || d >= programLength * 0.5;
  };

  /** Gevraagde positie (seconden vanaf het begin van het programma) begrensd op 0 ... duur - marge. */
  P.catchupSeek = function (seconds, duration) {
    var max = Math.max(0, (duration || 0) - P.SEEK_MARGIN);
    var t = +seconds;
    if (!isFinite(t)) t = 0;
    return Math.min(Math.max(0, t), max);
  };

  /** Het programma met een later begin (start + offset seconden), voor de terugkijk-URL van een nieuwe start. */
  P.catchupProgramAt = function (p, offsetSeconds) {
    var q = {};
    for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k)) q[k] = p[k];
    q.start = p.start + Math.round((+offsetSeconds || 0) * 1000);
    return q;
  };

  /** Alleen tonen als er minstens één zender met terugkijken is. */
  P.show = function (list) { return !!(list && list.length); };
})(typeof window !== 'undefined' ? window : globalThis);
