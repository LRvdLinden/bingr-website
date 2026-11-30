// Build 173: pure logica van de webspeler (web/js/player173.js). Draaien: node tools/test/player173_test.js
// Zelfde gevallen als tools/selftest (Apple) en Build173PlayerLogicTest.kt (Android).
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
global.window = globalThis;
(0, eval)(fs.readFileSync(path.join(__dirname, '../../web/js/player173.js'), 'utf8'));
const P = globalThis.B.p173;
let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const M = 60000, H = 3600000, now = Date.UTC(2026, 10, 15, 20, 0);

// 2. Vanaf het begin / Terug naar live
eq(P.canStartOver(true, now - 10 * M, now, 0), true, 'loopt 10 min, live');
eq(P.canStartOver(false, now - 10 * M, now, 0), false, 'zonder terugkijken nooit');
eq(P.canStartOver(true, now - 30000, now, 0), false, 'net begonnen');
eq(P.canStartOver(true, now - 10 * M, now, 590), false, 'al aan het begin');
eq(P.canStartOver(true, now + M, now, 0), false, 'nog niet begonnen');
eq(P.canStartOver(true, null, now, 0), false, 'geen gids');
eq(P.askStartOver(true, now - 5 * M, now + 30 * M, now), true, 'vraag bij een lopend programma');
eq(P.askStartOver(false, now - 5 * M, now + 30 * M, now), false, 'zonder terugkijken: direct live');
eq(P.askStartOver(true, now - 60000, now + 30 * M, now), false, 'pas 1 min bezig');
eq(P.askStartOver(true, now - 30 * M, now + 30000, now), false, 'bijna afgelopen');
eq(P.askStartOver(true, now - 30 * M, now - 31 * M, now), false, 'ongeldige tijden');
eq(P.canGoLive(now + M, now), true); eq(P.canGoLive(now - M, now), false); eq(P.canGoLive(null, now), false);

// 3. Zappen
eq(P.zapOrder(['NL', 'Sport', 'NL', 'BE', 'Sport'], [false, false, false, true, false], 'Sport'), [3, 1, 4, 0, 2], 'favorieten, categorie, rest');
eq(P.zapOrder(['A', 'B'], [], null), [0, 1], 'zonder favorieten en categorie: volgorde van de server');
const pc = new P.PreviousChannel();
pc.tuned('a'); eq([pc.current, pc.previous], ['a', null]);
pc.tuned('b'); eq([pc.current, pc.previous], ['b', 'a']);
pc.tuned('b'); eq([pc.current, pc.previous], ['b', 'a'], 'zelfde zender: niets');
pc.tuned(pc.previous); eq([pc.current, pc.previous], ['a', 'b'], 'terug en weer terug');

// 4. Dubbeltikken
const dt = new P.DoubleTap();
eq(dt.tap(true, 1000), { total: 10, delta: 10 });
eq(dt.tap(true, 1500), { total: 20, delta: 10 }, 'binnen 800 ms telt op');
eq(dt.tap(true, 2200), { total: 30, delta: 10 });
eq(dt.active(2900), true); eq(dt.active(3100), false);
eq(dt.tap(true, 3100), { total: 10, delta: 10 }, 'na het venster opnieuw');
eq(dt.tap(false, 3300), { total: -10, delta: -10 }, 'andere kant begint opnieuw');
eq(dt.tap(false, 3600), { total: -20, delta: -10 });
dt.reset(); eq(dt.active(3700), false);
eq(P.tapSide(10, 400), 'back'); eq(P.tapSide(390, 400), 'fwd'); eq(P.tapSide(200, 400), null); eq(P.tapSide(5, 0), null);

// 6. Eindtijd
eq(P.endsAt(now, 30 * M, 1), now + 30 * M);
eq(P.endsAt(now, 30 * M, 1.5), now + 20 * M, 'sneller afspelen');
eq(P.endsAt(now, 30 * M, 0), now + 30 * M, 'snelheid 0 = 1');
eq(P.endsAt(now, 0, 1), null); eq(P.endsAt(now, NaN, 1), null); eq(P.endsAt(now, Infinity, 1), null);

// 7. Ondertitels na terugspoelen
eq(P.rewindSubtitles(-10, false, true, true), true);
eq(P.rewindSubtitles(-30, false, true, true), true);
eq(P.rewindSubtitles(-31, false, true, true), false, 'te ver');
eq(P.rewindSubtitles(-5, false, true, true), false, 'te kort');
eq(P.rewindSubtitles(10, false, true, true), false, 'vooruit');
eq(P.rewindSubtitles(-10, true, true, true), false, 'staan al aan');
eq(P.rewindSubtitles(-10, false, false, true), false, 'geen spoor');
eq(P.rewindSubtitles(-10, false, true, false), false, 'instelling uit');
eq(P.rewindSubtitlesDone(100, 110, 90), false); eq(P.rewindSubtitlesDone(110, 110, 90), true, 'voorbij het punt');
eq(P.rewindSubtitlesDone(80, 110, 90), true, 'ver teruggesprongen');
eq(P.subtitleTrack(['en', 'nl'], ['nl']), 1);
eq(P.subtitleTrack(['English', 'Nederlands'], ['nl', 'en']), 1, 'naam van het spoor');
eq(P.subtitleTrack(['eng', 'dut'], ['nl-NL']), 1, 'regio en drieletterige code');
eq(P.subtitleTrack(['fr', 'de'], ['nl', 'en']), null);
eq(P.subtitleTrack(['de', 'en'], ['nl', 'en']), 1, 'tweede keus');
eq(P.subtitleTrack(['pt_BR'], ['pt']), 0);

// 9. Slaaptimer
eq(P.sleepDeadline(30, now, null), now + 30 * M);
eq(P.sleepDeadline('end', now, now + 12 * M), now + 12 * M, 'live: einde van het programma');
eq(P.sleepDeadline('end', now, null), null, 'aflevering: bij het einde');
eq(P.sleepDeadline('off', now, null), null);
eq(P.sleepDue(30, now + 30 * M, now + 29 * M, false), false);
eq(P.sleepDue(30, now + 30 * M, now + 30 * M, false), true);
eq(P.sleepDue('end', null, now, false), false); eq(P.sleepDue('end', null, now, true), true, 'na deze aflevering');
eq(P.sleepDue('end', now + M, now + M, false), true, 'einde programma');
eq(P.sleepDue('off', null, now, true), false); eq(P.sleepDue(null, null, now, true), false);
eq(P.countdown(0), '0:00'); eq(P.countdown(59001), '1:00'); eq(P.countdown(30 * M), '30:00'); eq(P.countdown(90 * M), '1:30:00'); eq(P.countdown(61500), '1:02');

// A. Weergave
eq(P.subSize('large'), 'large'); eq(P.subSize('x'), 'medium'); eq(P.subBackground('shadow'), 'shadow'); eq(P.subBackground(null), 'box');

// 0c. Trakt
eq(P.traktClassify(401), 'reauth'); eq(P.traktClassify(403), 'reauth'); eq(P.traktClassify(423), 'locked');
eq(P.traktClassify(429), 'transient'); eq(P.traktClassify(503), 'transient'); eq(P.traktClassify(null), 'transient');
eq(P.traktRefreshFailure([400, 401]), 'reauth', 'refresh-token geweigerd');
eq(P.traktRefreshFailure([400, null]), 'transient', 'netwerkfout = later opnieuw');
eq(P.traktInvalidGrant(400, { error: 'invalid_grant', error_description: 'session not found' }), true, 'invalid_grant (object)');
eq(P.traktInvalidGrant(400, '{"error":"invalid_grant"}'), true, 'invalid_grant (tekst)');
eq(P.traktInvalidGrant(400, { error: 'invalid_request' }), false); eq(P.traktInvalidGrant(401, 'invalid_grant'), false); eq(P.traktInvalidGrant(400, null), false);
eq(P.traktRefreshReauth([400, null], [{ error: 'invalid_grant' }, null]), true, 'invalid_grant telt, ook bij een netwerkfout erbij');
eq(P.traktRefreshReauth([400, 401], [null, null]), true); eq(P.traktRefreshReauth([null, null], [null, null]), false);
eq(P.traktRefreshReauth([400, 503], [null, null]), false); eq(P.traktRefreshReauth([], []), false);
eq(P.traktOAuthFallback(null), true); eq(P.traktOAuthFallback(0), true); eq(P.traktOAuthFallback(502), true);
eq(P.traktOAuthFallback(400), false); eq(P.traktOAuthFallback(401), false); eq(P.traktOAuthFallback(200), false);
eq(P.TRAKT_OAUTH_HOSTS, ['https://auth.trakt.tv', 'https://api.trakt.tv'], 'auth eerst');
eq(P.traktScrobbleIgnorable('stop', 422, 0.4), true); eq(P.traktScrobbleIgnorable('stop', 422, 5), false);
eq(P.traktScrobbleIgnorable('start', 422, 0), false); eq(P.traktScrobbleIgnorable('stop', 500, 0), false);
var sentP = {}, kP = P.traktPlayKeys('tt1', [{ season: 1, number: 2 }, { season: 1, number: 2 }, { season: 1, number: 3 }], 'T1');
eq(kP.length, 2, 'dubbele aflevering weg'); eq(P.traktAlreadySent(sentP, kP), false); eq(P.traktAlreadySent(sentP, kP), true, 'zelfde play nog eens');
eq(P.traktAlreadySent(sentP, P.traktPlayKeys('tt1', [{ season: 1, number: 2 }], 'T2')), false, 'ander tijdstip');
eq(P.traktAlreadySent(sentP, P.traktPlayKeys('tt9', null, 'T1')), false); eq(P.traktAlreadySent(sentP, P.traktPlayKeys('tt9', null, 'T1')), true, 'film nog eens');
eq(P.traktAlreadySent({}, []), false);
eq(P.traktActivitySignature({ all: 'X', movies: { watched_at: 'm1', paused_at: 'mp' }, episodes: { watched_at: 'e1' }, watchlist: { updated_at: 'w1' } }), 'm1|e1|mp||w1', 'activiteit per onderdeel');
eq(P.traktActivitySignature({ all: 'Y', movies: { watched_at: 'm1', paused_at: 'mp' }, episodes: { watched_at: 'e1' }, watchlist: { updated_at: 'w1' } }), 'm1|e1|mp||w1', 'alleen `all` verandert: zelfde');
eq(P.traktActivitySignature({ all: 'X' }), 'X', 'terugval op all'); eq(P.traktActivitySignature(null), null);
eq(P.watchedWith(true, false, false), true, 'lokaal gezien zonder Trakt'); eq(P.watchedWith(false, true, true), true); eq(P.watchedWith(false, false, true), false);
eq(P.resumeFraction(0.4, 0.9), 0.4); eq(P.resumeFraction(null, 0.9), 0.9); eq(P.resumeFraction(null, null), 0);
// build 206: beoordelingen van Trakt
var real = P.traktRatingsParse({ trakt: { rating: 8.48202, votes: 751, distribution: { 1: 1, 10: 302 } }, tmdb: { rating: 7.644, votes: 73, link: 'https://www.themoviedb.org/tv/292741' },
  imdb: { rating: 7.4, votes: 5958, link: 'https://www.imdb.com/title/tt0' }, metascore: { link: 'x', rating: 70 },
  rotten_tomatoes: { link: 'x', rating: 84, state: 'fresh', user_rating: 60, user_state: 'upright' }, mal: { rating: null, votes: 0, link: null } });
eq(real.trakt.text, '8.5', 'echt: trakt'); eq(real.trakt.votes, 751);
eq(real.others.map(function (e) { return e.source + ' ' + e.text; }), ['TMDB 7.6', 'IMDb 7.4', 'Metascore 70', 'Rotten Tomatoes 84%'], 'echt: bronnen, mal null verborgen');
eq(real.others[3].audience, '60%', 'echt: RT publiek'); eq(real.others[0].votes, 73); eq(real.others[2].votes, null);
eq(P.traktRatingsParse({ rotten_tomatoes: { rating: null, user_rating: 55 } }).others[0].audience, '55%');
var rt = P.traktRatingsParse({ ratings: { trakt: { rating: 8.4567, votes: 12345, distribution: { 1: 10, 2: 0, 3: 5, 4: 0, 5: 0, 6: 0, 7: 20, 8: 40, 9: 80, 10: 100 } }, tmdb: { rating: 8.1 }, imdb: { rating: 8.2, votes: 5 },
  metascore: { rating: 75 }, rotten_tomatoes: { rating: 91, type: 'critic' }, myanimelist: null } });
eq(rt.trakt.text, '8.5'); eq(rt.trakt.votes, 12345); eq(rt.trakt.distribution.length, 10);
eq(rt.others.map(function (e) { return e.source + ' ' + e.text; }), ['TMDB 8.1', 'IMDb 8.2', 'Metascore 75', 'Rotten Tomatoes 91%'], 'bronnen, null verborgen');
eq(P.traktRatingsParse({ myanimelist: { rating: 7.9 } }).others.map(function (e) { return e.source + ' ' + e.text; }), ['MyAnimeList 7.9'], 'MyAnimeList alleen als aanwezig');
eq(P.traktRatingsParse({ rating: 8, votes: 50, distribution: { 1: 1, 10: 3 } }).trakt.text, '8.0', 'klassiek');
eq(P.traktRatingsParse({ external: { tmdb: 7.7 } }).others[0].text, '7.7');
eq(P.traktRatingsParse(null), null); eq(P.traktRatingsParse({}), null); eq(P.traktRatingsParse('x'), null); eq(P.traktRatingsParse([1]), null);
eq(P.traktRatingsParse({ rating: 0, votes: 0, imdb: 0, tmdb: null }), null, 'alles 0/null');
eq(P.traktRatingsParse({ imdb: 81, metascore: 250 }), null, 'buiten bereik');
eq(P.traktRatingsPath('movie', 'tt1'), '/movies/tt1/ratings'); eq(P.traktRatingsPath('show', 'tt1'), '/shows/tt1/ratings');
eq(P.traktRatingsPath('show', 'tt1', 2), '/shows/tt1/seasons/2/ratings'); eq(P.traktRatingsPath('show', 'tt1', 2, 5), '/shows/tt1/seasons/2/episodes/5/ratings');
eq(P.traktRatingsPath('movie', null), null); eq(P.traktRatingsPath('movie', 'tt1/../x'), null);
eq(P.traktRatingsFresh(0, true, 11 * 3600000), true); eq(P.traktRatingsFresh(0, true, 12 * 3600000), false);
eq(P.traktRatingsFresh(0, false, 1800000), true); eq(P.traktRatingsFresh(0, false, 7200000), false);
eq(P.traktRatingsAllow(new Array(449).fill(1000), 2000), true); eq(P.traktRatingsAllow(new Array(450).fill(1000), 2000), false); eq(P.traktRatingsAllow(new Array(450).fill(1000), 400000), true);
eq(P.traktRatingsWait(120), 120000); eq(P.traktRatingsWait(null), 60000); eq(P.traktRatingsWait(999999), 3600000);
eq(P.traktRatingBars([10, 0, 5, 0, 0, 0, 20, 40, 80, 100])[9], 1); eq(P.traktRatingBars(null), []); eq(P.traktRatingBars([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), []);
eq(P.traktVotesText(999), '999'); eq(P.traktVotesText(1234), '1.2K'); eq(P.traktVotesText(25000), '25K'); eq(P.traktVotesText(1500000), '1.5M');
eq(P.traktRatingsDropShown(rt.others, ['imdb', 'tomatoes', 'metacritic', 'tmdb']), [], 'niet dubbel met MDBList');
eq(P.traktRatingsDropShown(rt.others, ['tomatoesaudience']).length, 4, 'publiek is iets anders');
eq(P.traktRatingsDropShown(rt.others, ['imdb']).map(function (e) { return e.source; }), ['TMDB', 'Metascore', 'Rotten Tomatoes']);
eq(P.traktRefreshFailure([500]), 'transient'); eq(P.traktRefreshFailure([]), 'transient');
eq(P.traktShowWarning(null, now - 48 * H, now), false);
eq(P.traktShowWarning('reauth', null, now), true); eq(P.traktShowWarning('locked', null, now), true);
eq(P.traktShowWarning('transient', now - 23 * H, now), false, 'tijdelijk < 24 uur: geen waarschuwing');
eq(P.traktShowWarning('transient', now - 24 * H, now), true, 'tijdelijk ≥ 24 uur');
eq(P.traktShowWarning('transient', null, now), false);
eq(P.traktNextFailure('reauth', 'transient'), 'reauth', 'tijdelijk overschrijft geen blijvende fout');
eq(P.traktNextFailure(null, 'transient'), 'transient'); eq(P.traktNextFailure('transient', 'locked'), 'locked');
const loc = { accessToken: 'A2', expiresAt: now + 90 * 24 * H };
eq(P.traktAdoptRemote(loc, { accessToken: 'A1', expiresAt: now + 89 * 24 * H }), false, 'ouder token uit het account niet over een nieuwer');
eq(P.traktAdoptRemote(loc, { accessToken: 'A3', expiresAt: now + 91 * 24 * H }), true, 'nieuwer token wel');
eq(P.traktAdoptRemote(loc, { accessToken: 'A2', expiresAt: now }), true, 'hetzelfde token');
eq(P.traktAdoptRemote(null, { accessToken: 'A1', expiresAt: now }), true, 'hier geen token');

// 0c. OpenSubtitles
eq(P.osShouldRenew(now - 22 * H, now, true), false);
eq(P.osShouldRenew(now - 23 * H, now, true), true, 'na 23 uur stil vernieuwen');
eq(P.osShouldRenew(now - 23 * H, now, false), false, 'zonder wachtwoord niet');
eq(P.osShouldRenew(null, now, true), true, 'onbekend = vernieuwen');
eq(P.osShouldRenew(now + H, now, true), true, 'klok verzet');
eq(P.osOnResponse(401, true, true), 'relogin'); eq(P.osOnResponse(401, true, false), 'expired');
eq(P.osOnResponse(401, false, true), 'keep', 'zonder token (zoeken)');
eq(P.osOnResponse(429, true, true), 'keep'); eq(P.osOnResponse(503, true, true), 'keep'); eq(P.osOnResponse(null, true, true), 'keep', 'netwerkfout');
eq(P.osLoginResult(200), 'ok'); eq(P.osLoginResult(400), 'bad'); eq(P.osLoginResult(401), 'bad');
eq(P.osLoginResult(403), 'transient'); eq(P.osLoginResult(429), 'transient'); eq(P.osLoginResult(502), 'transient'); eq(P.osLoginResult(null), 'transient');

console.log('player173: ' + n + ' controles ok');
