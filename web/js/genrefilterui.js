/*
 * Build 217: knop "Genre" met een menu waarin je meerdere genres aanvinkt (naast Sorteren). Het menu blijft open tot je het sluit
 * (Esc, Backspace, buiten tikken), bedienbaar met muis, aanraking en pijltjestoetsen/afstandsbediening. Op de telefoon als blad
 * van onderen. Pagina's geven cfg: {selected(), options() -> [{key, name, count, on}], toggle(key), clear(), filling(),
 * onOpen(), focusBack()}; de pagina tekent zelf de lijst opnieuw, het menu leest cfg steeds opnieuw.
 */
(function () {
  'use strict';
  var B = window.B;
  var U = B.ui, h = U.h;
  var L = function () { return B.L.apply(null, arguments); };
  var GF = B.genreFilter;
  var UI = B.genreFilterUI = {};
  var cur = null; // het open menu: {close, render}

  function labelOf(cfg) { return GF.label(L('Genre'), cfg.selected()); }

  /** De knop (zelfde uiterlijk als Sorteren). b.refresh() werkt het opschrift bij. */
  UI.button = function (cfg) {
    var b = U.button(labelOf(cfg), function () { UI.open(cfg, b); }, { icon: 'filter', cls: 'cat-sort cat-genre', title: L('Genre') });
    b.setAttribute('aria-haspopup', 'menu');
    b.refresh = function () {
      var s = b.querySelector('span'); if (s) s.textContent = labelOf(cfg);
      b.classList.toggle('on', cfg.selected().length > 0);
    };
    b.classList.toggle('on', cfg.selected().length > 0);
    return b;
  };

  UI.close = function () { if (cur) cur.close(); };
  /** Opties veranderd (bijvoorbeeld TMDB-genres erbij): het open menu opnieuw tekenen. */
  UI.refresh = function () { if (cur) cur.update(); };
  /** Handtekening van wat het menu toont (genres, aantallen, keuze, aanvullen-regel): alleen bij verschil opnieuw tekenen. */
  UI.signature = function (opts, sel, filling) {
    return opts.map(function (o) { return o.key + ':' + o.count + (o.on ? '*' : ''); }).join(',') + '|' + (sel || []).join(',') + '|' + (filling ? 1 : 0);
  };
  UI.isOpen = function () { return !!cur; };

  UI.open = function (cfg, anchor) {
    UI.close();
    if (cfg.onOpen) cfg.onOpen();
    var phone = U.isPhone();
    var menu = h('div.menu.gf-menu' + (phone ? '.gf-sheet' : ''), { role: 'menu', 'aria-label': L('Genre') });
    var veil = h('div.menu-veil');
    var prev = document.activeElement;
    function items() { return Array.prototype.slice.call(menu.querySelectorAll('.menu-it')); }
    function close() {
      if (cur && cur.menu === menu) cur = null;
      veil.remove(); menu.remove(); document.removeEventListener('keydown', onKey, true);
      var back = cfg.focusBack ? cfg.focusBack() : null;
      try { (back || (prev && document.contains(prev) ? prev : anchor)).focus({ preventScroll: true }); } catch (e) { /* stil */ }
    }
    function onKey(e) {
      if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); close(); return; }
      var all = items(), i = all.indexOf(document.activeElement), n = -1;
      if (e.key === 'ArrowDown') n = (i + 1) % all.length;
      else if (e.key === 'ArrowUp') n = (i - 1 + all.length) % all.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = all.length - 1;
      else return;
      e.preventDefault(); e.stopPropagation();
      if (all[n]) all[n].focus();
    }
    var sig = '';
    function render(focusKey) {
      var opts = cfg.options(), sel = cfg.selected();
      var had = document.activeElement && menu.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null;
      U.clear(menu);
      menu.appendChild(h('div.menu-title', L('Genre')));
      if (sel.length) {
        var clr = h('button.menu-it.gf-clear', { type: 'button', role: 'menuitem', 'data-k': '' }, [U.icon('close'), h('span', L('Clear filter'))]);
        clr.addEventListener('click', function (e) { e.stopPropagation(); cfg.clear(); if (anchor.refresh) anchor.refresh(); render(''); });
        menu.appendChild(clr);
      }
      var busy = !!(cfg.filling && cfg.filling());
      sig = UI.signature(opts, sel, busy);
      // zijn er al genres (provider of TMDB-cache), dan staan die er direct; "Bezig met aanvullen…" is dan een kleine regel onderaan
      if (!opts.length) menu.appendChild(h('div.gf-none', busy ? L('Filling in genres…') : L('No genres found yet.')));
      opts.forEach(function (o) {
        var b = h('button.menu-it.gf-it' + (o.on ? '.on' : ''), { type: 'button', role: 'menuitemcheckbox', 'aria-checked': o.on ? 'true' : 'false', 'data-k': o.key },
          [U.icon(o.on ? 'check' : 'blank'), h('span', o.name), h('span.gf-n', String(o.count))]);
        b.addEventListener('click', function (e) { e.stopPropagation(); cfg.toggle(o.key); if (anchor.refresh) anchor.refresh(); render(o.key); });
        menu.appendChild(b);
      });
      if (opts.length && busy) menu.appendChild(h('div.gf-fill', { role: 'status' }, [h('span.gf-dot'), h('span', L('Filling in genres…'))]));
      var want = focusKey != null ? focusKey : had;
      var all = items(), f = null;
      if (want != null) f = all.filter(function (x) { return x.getAttribute('data-k') === want; })[0];
      (f || all[0] || menu).focus && (f || all[0] || menu).focus({ preventScroll: true });
    }
    veil.addEventListener('click', close);
    veil.addEventListener('contextmenu', function (e) { e.preventDefault(); close(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(veil);
    document.body.appendChild(menu);
    cur = { menu: menu, close: close, render: function () { render(); },
      update: function () { var o = cfg.options(); if (UI.signature(o, cfg.selected(), !!(cfg.filling && cfg.filling())) !== sig) render(); } };
    render();
    if (!phone) {
      var r = anchor.getBoundingClientRect();
      var mw = menu.offsetWidth, mh = menu.offsetHeight;
      var x = Math.max(8, Math.min(r.left, window.innerWidth - mw - 8)), y = r.bottom + 6;
      if (y + mh > window.innerHeight - 8) y = Math.max(8, window.innerHeight - mh - 8);
      menu.style.left = x + 'px'; menu.style.top = y + 'px';
    }
  };
})();
