/*
 * Build 206: beoordelingen van Trakt op het detailscherm (film, serie, seizoen, aflevering). Trakt-score (0-10), aantal
 * stemmen, verdeling (klein staafdiagram) en TMDB, IMDb, Metascore, Rotten Tomatoes (MyAnimeList alleen als aanwezig).
 * Publiek endpoint zonder Trakt-account (zie connections.js, Trakt.ratings). Geen koppel-prompt, geen foutmelding, geen
 * spinner: zonder gegevens blijft het blok weg. Bronnen die al in de Beoordelingen-rij (MDBList) staan, niet dubbel.
 */
(function () {
  'use strict';
  var B = window.B, U = B.ui, h = U.h, P = B.p173;
  var L = function () { return B.L.apply(null, arguments); };
  var UI = B.b206ui = {};

  /** Element met de beoordelingen, of null. res = {trakt, others}; shown = bronsleutels van de MDBList-rij; season/episode = {label, entry}. */
  UI.block = function (res, shown, season, episode) {
    var t = res && res.trakt, others = P.traktRatingsDropShown((res && res.others) || [], shown);
    if (!t && !others.length && !season && !episode) return null;
    var kids = [h('h3.dt-trk-title', L('Ratings on Trakt'))];
    if (t) {
      var left = [h('div.dt-trk-score', t.text)];
      if (t.votes) left.push(h('div.dt-trk-votes', L('%@ votes', P.traktVotesText(t.votes))));
      var row = [h('div.dt-trk-main', left)];
      var bars = P.traktRatingBars(t.distribution);
      if (bars.length) {
        row.push(h('div.dt-trk-bars', { role: 'img', 'aria-label': L('Ratings on Trakt') }, bars.map(function (b, i) {
          var bar = h('span.dt-trk-bar', { title: String(i + 1) + ': ' + t.distribution[i] });
          bar.style.height = Math.max(6, Math.round(b * 100)) + '%';
          return bar;
        })));
      }
      kids.push(h('div.dt-trk-row', row));
    }
    if (others.length) kids.push(h('div.dt-trk-ext', others.map(function (e) { return e.source + ' ' + e.text + (e.audience ? ' (' + L('Audience') + ' ' + e.audience + ')' : ''); }).join('  ·  ')));
    [season, episode].forEach(function (x) {
      if (!x || !x.entry) return;
      kids.push(h('div.dt-trk-sub', x.label + ': ' + x.entry.text + (x.entry.votes ? ' (' + L('%@ votes', P.traktVotesText(x.entry.votes)) + ')' : '')));
    });
    kids.push(h('div.dt-trk-src', L('Scores from Trakt, TMDB, IMDb, Metacritic and Rotten Tomatoes.')));
    return h('div.dt-trk', kids);
  };
})();
