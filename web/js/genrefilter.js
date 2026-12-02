/*
 * Build 217: genrefilter voor lijsten (categoriepagina en categorie van je server): pure logica zonder DOM, getest in
 * tools/test/build217_test.js. Meerdere genres tegelijk, een titel moet ze allemaal hebben (EN). De genre-sleutels komen uit
 * B.categories (itemGenres: TMDB-genres uit de cache, anders de genres van de server, anders de naam van de categorie).
 */
(function (root) {
  'use strict';
  var B = root.B = root.B || {};
  var G = B.genreFilter = {};

  G.MAX = 8; // hooguit zoveel genres tegelijk (ook in de URL)

  /** ?genre=action,comedy -> ['action', 'comedy'] (alleen geldige sleutels, zonder dubbele, hooguit MAX). */
  G.parse = function (str, valid) {
    var out = [];
    String(str == null ? '' : str).split(',').forEach(function (k) {
      k = k.trim().toLowerCase();
      if (k && out.indexOf(k) < 0 && (!valid || valid(k)) && out.length < G.MAX) out.push(k);
    });
    return out;
  };
  G.serialize = function (sel) { return (sel || []).join(','); };
  /** Sleutel erbij of eraf; geeft een nieuwe lijst. */
  G.toggle = function (sel, key) {
    sel = sel || [];
    var i = sel.indexOf(key);
    if (i >= 0) return sel.slice(0, i).concat(sel.slice(i + 1));
    return sel.length >= G.MAX ? sel.slice() : sel.concat([key]);
  };
  /** Genres per titel (een lijst per titel, in dezelfde volgorde); een fout in keysFn geeft een lege lijst. */
  G.keysList = function (items, keysFn) {
    return (items || []).map(function (x) { try { return keysFn(x) || []; } catch (e) { return []; } });
  };
  /** {sleutel: aantal titels} over alle titels. */
  G.counts = function (lists) {
    var c = {};
    (lists || []).forEach(function (ks) { ks.forEach(function (k) { c[k] = (c[k] || 0) + 1; }); });
    return c;
  };
  /**
   * Opties voor het menu: [{key, count, on}], de grootste eerst, bij gelijk aantal in de volgorde van `order` (lijst met
   * sleutels). `exclude` = sleutels die niet getoond worden (het genre van de categorie zelf). Gekozen genres blijven
   * zichtbaar, ook met aantal 0, zodat je ze weer uit kunt zetten.
   */
  G.options = function (counts, order, selected, exclude) {
    selected = selected || []; exclude = exclude || []; order = order || [];
    var keys = Object.keys(counts || {});
    selected.forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    return keys.filter(function (k) { return exclude.indexOf(k) < 0 && ((counts[k] || 0) > 0 || selected.indexOf(k) >= 0); })
      .map(function (k) { return { key: k, count: counts[k] || 0, on: selected.indexOf(k) >= 0 }; })
      .sort(function (a, b) {
        var oa = order.indexOf(a.key), ob = order.indexOf(b.key);
        return b.count - a.count || (oa < 0 ? 999 : oa) - (ob < 0 ? 999 : ob) || (a.key < b.key ? -1 : 1);
      });
  };
  /** Alleen de titels met alle gekozen genres; zonder keuze dezelfde lijst. */
  G.filter = function (items, lists, selected) {
    if (!selected || !selected.length) return items;
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var ks = lists[i] || [], ok = true;
      for (var j = 0; j < selected.length; j++) if (ks.indexOf(selected[j]) < 0) { ok = false; break; }
      if (ok) out.push(items[i]);
    }
    return out;
  };
  /** Tekst op de knop: "Genre" of "Genre · 2". */
  G.label = function (base, selected) { return selected && selected.length ? base + ' · ' + selected.length : base; };
  if (typeof module !== 'undefined' && module.exports) module.exports = G;
})(typeof window !== 'undefined' ? window : globalThis);
