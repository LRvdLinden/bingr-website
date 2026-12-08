/*
 * Bronnen lezen: M3U/M3U8, Xtream Codes en Stalker (MAC-portal), plus de XMLTV-gids.
 * Zelfde id's als Android en iOS (x123, xv456, xs789, xe…, st…, "<8 tekens bron-id>-<hash>"),
 * zodat voortgang, lijsten en collecties tussen de apps gelijk blijven.
 */
(function () {
  'use strict';
  var B = window.B;
  var L = function () { return B.L.apply(null, arguments); };
  var P = B.providers = {};

  function urlValue(s) { s = s == null ? '' : String(s).trim(); return s ? s : null; }
  P.urlValue = urlValue;

  // MARK: M3U (= M3UParser.kt)

  var attrRe = /([\w-]+)="([^"]*)"/g;
  function lastTopLevelComma(s) {
    var q = false;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '"') q = !q; else if (c === ',' && !q) return i;
    }
    return -1;
  }
  P.m3uEntries = function (text) {
    var out = [];
    var pendingName = null, pendingAttrs = {}, groupOverride = null;
    var lines = text.split(/\r?\n/);
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li].trim();
      if (!line) continue;
      if (line.indexOf('#EXTINF') === 0) {
        var ci = lastTopLevelComma(line);
        var header = ci >= 0 ? line.substring(0, ci) : line;
        var name = ci >= 0 ? line.substring(ci + 1).trim() : '';
        var attrs = {}, m;
        attrRe.lastIndex = 0;
        while ((m = attrRe.exec(header)) !== null) attrs[m[1].toLowerCase()] = m[2];
        pendingName = name || attrs['tvg-name'] || '?';
        pendingAttrs = attrs;
      } else if (line.indexOf('#EXTGRP:') === 0) {
        groupOverride = line.substring(8);
      } else if (line.charAt(0) === '#') {
        // overslaan
      } else if (pendingName != null) {
        if (pendingAttrs['group-title'] == null && groupOverride != null) pendingAttrs['group-title'] = groupOverride;
        out.push({ name: pendingName, attrs: pendingAttrs, url: line });
        pendingName = null; groupOverride = null;
      }
    }
    return out;
  };

  /** build 147: M3U-bouwer per regel (add), zodat een grote lijst ook in stukjes kan (P.m3uLibraryAsync). */
  function m3uBuilder(playlistID, header) {
    var channels = [], movies = [], seriesMap = {}, seriesEps = {}, seriesOrder = [];
    header = header || {};
    var number = 0;
    var other = L('Other');
    var prefix = String(playlistID).slice(0, 8);
    function add(e) {
      var group = e.attrs['group-title'] || other;
      var logo = urlValue(e.attrs['tvg-logo']);
      var lower = e.url.toLowerCase();
      var parsed = B.parseTitle(e.name);
      var id = prefix + '-' + B.stableHash(e.url);
      var looksSeries = lower.indexOf('/series/') >= 0 || (parsed.season != null && parsed.episode != null);
      var looksMovie = !looksSeries && (lower.indexOf('/movie/') >= 0 || /\.(mkv|mp4|avi)$/.test(lower));
      if (looksSeries) {
        var sKey = parsed.title.toLowerCase();
        if (!seriesMap[sKey]) {
          seriesMap[sKey] = { id: 's-' + B.stableHash(group + sKey), title: parsed.title, year: parsed.year, poster: logo, group: group, episodes: [] };
          var scl = B.clang.parse(e.name);
          if (scl) seriesMap[sKey].cl = scl;
          seriesEps[sKey] = [];
          seriesOrder.push(sKey);
        }
        var eps = seriesEps[sKey];
        eps.push({
          id: id, seriesID: seriesMap[sKey].id, season: parsed.season || 1,
          number: parsed.episode || (eps.length + 1), title: e.name, streamURL: urlValue(e.url), still: logo
        });
      } else if (looksMovie) {
        var mo = { id: id, title: parsed.title, year: parsed.year, poster: logo, group: group, streamURL: urlValue(e.url) };
        // taal-tag uit de naam bewaren voordat het opschonen hem weghaalt ("Animal (IT)")
        var mcl = B.clang.parse(e.name);
        if (mcl) mo.cl = mcl;
        movies.push(mo);
      } else {
        number++;
        // build 178: alle varianten (catchup, catchup-days, tvg-rec, timeshift, tv_archive …), ook op #EXTM3U
        var cu = B.b178.m3u(e.attrs, header);
        var chn = {
          id: id, name: e.name, logo: logo, group: group, streamURL: urlValue(e.url),
          epgID: e.attrs['tvg-id'] || null, number: parseInt(e.attrs['tvg-chno'] || '', 10) || number, catchupDays: cu.days
        };
        if (cu.days > 0 && cu.type) chn.catchupType = cu.type;
        if (cu.days > 0 && cu.source) chn.catchupSource = cu.source;
        channels.push(chn);
      }
    }
    function done() {
      var series = seriesOrder.map(function (k) {
        var s = seriesMap[k];
        s.episodes = seriesEps[k].sort(function (a, b) { return a.season - b.season || a.number - b.number; });
        return s;
      });
      var lib = { channels: channels, movies: movies, series: series, epg: {} };
      // build 147 (diagnose): per soort wat de lijst leverde (één bestand: ophalen mislukt geldt dan voor alles)
      lib.fetch = { live: { status: channels.length ? 'ok' : 'empty', count: channels.length }, movie: { status: movies.length ? 'ok' : 'empty', count: movies.length },
        series: { status: series.length ? 'ok' : 'empty', count: series.length } };
      return lib;
    }
    return { add: add, done: done };
  }
  /** Build 178: de attributen op de regel #EXTM3U (sleutels in kleine letters) */
  P.m3uHeader = function (text) {
    var first = (String(text || '').slice(0, 4096).split(/\r?\n/)[0] || '').replace(/^\uFEFF/, '').trim();
    var out = {}, m;
    if (first.indexOf('#EXTM3U') !== 0) return out;
    var re = /([\w-]+)="([^"]*)"/g;
    while ((m = re.exec(first)) !== null) out[m[1].toLowerCase()] = m[2];
    return out;
  };
  P.m3uLibrary = function (text, playlistID) {
    var b = m3uBuilder(playlistID, P.m3uHeader(text)), entries = P.m3uEntries(text);
    for (var i = 0; i < entries.length; i++) b.add(entries[i]);
    return b.done();
  };
  /** build 147: zelfde uitkomst als m3uLibrary, maar de regels in stukjes (de hoofdthread blijft vrij). */
  P.m3uLibraryAsync = function (text, playlistID) {
    var b = m3uBuilder(playlistID, P.m3uHeader(text)), entries = P.m3uEntries(text);
    text = null;
    return B.task.run('parse', function () { return B.chunked(entries, b.add); }).then(function () { return b.done(); });
  };

  P.m3uEpgURL = function (text) {
    var first = (text.split(/\r?\n/)[0] || '').replace(/^﻿/, '').trim();
    if (first.indexOf('#EXTM3U') !== 0) return null;
    var keys = ['url-tvg', 'x-tvg-url', 'tvg-url'];
    for (var i = 0; i < keys.length; i++) {
      var start = first.indexOf(keys[i] + '="');
      if (start >= 0) {
        var rest = first.substring(start + keys[i].length + 2);
        var end = rest.indexOf('"');
        if (end >= 0) return urlValue(rest.substring(0, end).split(',')[0]);
      }
    }
    return null;
  };

  // MARK: Xtream Codes (= XtreamClient.kt)

  function Xtream(source, password) {
    this.server = B.normalizedServer(source.serverURL);
    this.username = source.username || '';
    this.password = password || '';
    this.preferHLS = !!source.preferHLS;
  }
  Xtream.prototype.api = function (action, extra) {
    var q = [['username', this.username], ['password', this.password]];
    if (action) q.push(['action', action]);
    if (extra) q = q.concat(extra);
    return B.query(this.server + '/player_api.php', q);
  };
  Xtream.prototype.authenticate = function () {
    var self = this;
    return B.getJSON(this.api(), null, 30000).then(function (r) {
      if (!r || !r.user_info || B.int(r.user_info.auth) !== 1) throw new Error(L("Couldn't sign in to the server. Check the server, username and password."));
      var c = providerConnections(r.user_info);
      if (c) P.providerLimit.store(self.server, self.username, c);
      P.serverTZ.store(self.server, self.username, r.server_info && r.server_info.timezone);   // build 178
      return r;
    });
  };
  /**
   * Verbindingslimiet van de provider (user_info.max_connections / active_cons), vers opgehaald, of null als de
   * server die niet meestuurt. Korte time-out: alleen om bij een mislukte stream de juiste foutmelding te kiezen.
   */
  Xtream.prototype.connections = function (timeout) {
    var self = this;
    return B.getJSON(this.api(), null, timeout || 6000).then(function (r) {
      var c = providerConnections(r && r.user_info);
      if (c) P.providerLimit.store(self.server, self.username, c);
      return c;
    }, function () { return null; });
  };

  /*
   * Limiet van de IPTV-provider (Xtream). Staat los van de streamlimiet van Bingr (eigen telling op de server);
   * die wordt hier nooit uit afgeleid. Alleen om bij een mislukte stream te zeggen dat de provider vol zit, in plaats
   * van een algemene fout. Niet vooraf blokkeren: active_cons loopt bij providers achter.
   */
  function providerConnections(u) {
    if (!u) return null;
    var max = B.int(u.max_connections);
    if (max == null) return null;
    return { max: max, active: B.int(u.active_cons) || 0 };
  }
  function providerAtLimit(c) { return !!c && c.max > 0 && c.active >= c.max; }
  function providerMessage(c) {
    return c.max === 1
      ? L('Your IPTV subscription allows 1 connection at a time and it is in use. This is a limit of your provider, not of Bingr.')
      : L('Your IPTV subscription allows up to %d connections at the same time and they are all in use. This is a limit of your provider, not of Bingr.', c.max);
  }
  P.providerLimit = {
    cache: {},
    store: function (server, username, c) { this.cache[server + '|' + username] = { c: c, at: Date.now() }; },
    client: function (src) {
      return src && src.kind === 'Xtream Codes' ? new Xtream(src, B.data.secret(src, 'password')) : null;
    },
    /** Vóór het afspelen: de limiet van de provider alvast ophalen (alleen Xtream; blokkeert niets). */
    prime: function (src) {
      var x = this.client(src);
      if (!x) return;
      var e = this.cache[x.server + '|' + x.username];
      if (e && Date.now() - e.at < 60000) return;
      x.connections().then(B.noop, B.noop);
    },
    /** Build 208: sleutel van het provideraccount (server + gebruiker): twee servers met hetzelfde account delen de limiet. */
    keyOf: function (src) {
      var x = this.client(src);
      return x ? (x.server + '|' + x.username).toLowerCase() : null;
    },
    /** Build 208: bewaarde stand als die jonger is dan ttl (ms): {max, active}, null = geen limiet bekend, undefined = verversen. */
    peek: function (src, ttl) {
      var x = this.client(src);
      if (!x) return null;
      var e = this.cache[x.server + '|' + x.username];
      return e && Date.now() - e.at < ttl ? e.c : undefined;
    },
    /** Build 208: stand van de limiet (bewaard als die vers is, anders met een korte time-out ophalen); null als onbekend. */
    status: function (src, ttl, timeout) {
      var self = this, x = this.client(src);
      if (!x) return Promise.resolve(null);
      var k = x.server + '|' + x.username, e = this.cache[k];
      if (e && Date.now() - e.at < ttl) return Promise.resolve(e.c);
      return x.connections(timeout).then(function (c) {
        if (!c) self.cache[k] = { c: null, at: Date.now() };
        return c;
      });
    },
    /** Tip onder de providermelding: een net gesloten verbinding telt bij de provider vaak nog even mee. */
    tip: function () {
      return L('Stop the stream on your other device, or wait a moment: your provider sometimes only releases a connection you just closed after a minute.');
    },
    /** Na een mislukte stream: melding als alle verbindingen van de provider in gebruik zijn, anders null (M3U: null). */
    failureMessage: function (src) {
      var self = this, x = this.client(src);
      if (!x) return Promise.resolve(null);
      return x.connections().then(function (c) {
        var e = self.cache[x.server + '|' + x.username];
        c = c || (e && e.c);
        return providerAtLimit(c) ? providerMessage(c) : null;
      }, function () { return null; });
    }
  };
  function items(j) {
    if (Array.isArray(j)) return j;
    if (j && typeof j === 'object') return Object.keys(j).map(function (k) { return j[k]; });
    return [];
  }
  Xtream.prototype.list = function (action) {
    return B.getJSON(this.api(action), null, 120000).then(items, function () { return []; });
  };
  /** Korte foutcode zonder adres (diagnose): timeout, network, http_500, bad_json, proxy_tls_failed (build 151c), … */
  function errCode(e) {
    var m = String((e && e.message) || 'error');
    return /^(timeout|network|bad_json|bad_url|http_\d{3}|proxy_[a-z_]{1,40})$/.test(m) ? m : 'error';
  }
  P.errCode = errCode;
  /** build 147: zoals list, maar met de uitkomst: {list, failed, error}. Een fout bij de ene lijst raakt de andere niet. */
  Xtream.prototype.listStatus = function (action) {
    return B.getJSON(this.api(action), null, 120000).then(function (j) { return { list: items(j), failed: false }; },
      function (e) { return { list: [], failed: true, error: errCode(e) }; });
  };
  /** build 225: zoals listStatus, met ook de tekst van het antwoord (voor de vingerafdruk van de categorieën; klein). */
  Xtream.prototype.listStatusHashed = function (action) {
    return B.http(this.api(action), { timeout: 120000 }).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw B.httpError(r);
      if (r.json == null) throw new B.NetError('bad_json');
      return { list: items(r.json), failed: false, text: typeof r.text === 'string' ? r.text : null };
    }).catch(function (e) { return { list: [], failed: true, error: errCode(e) }; });
  };
  function catMap(cats, other) {
    var m = {};
    cats.forEach(function (c) { var id = B.str(c && c.category_id); if (id != null && !B.has(m, id)) m[id] = c.category_name || other; });
    return m;
  }
  /**
   * build 147: bibliotheek in stukjes omzetten (10k+ films hield de hoofdthread honderden ms vast) en per soort de
   * uitkomst bijhouden (lib.fetch: ok / empty / failed met een korte foutcode). Series wachten niet eindeloos: zijn
   * zenders en films er al en duren de series nog langer dan LATE_MS, dan gaat de bibliotheek zonder series door
   * (series: failed, "timeout") en komen ze via opts.onLateSeries(series, fetch) alsnog binnen als ze toch aankomen.
   */
  var LATE_MS = 45000;
  Xtream.prototype.library = function (opts) {
    var self = this;
    opts = opts || {};
    var other = L('Other');
    var ext = self.preferHLS ? 'm3u8' : 'ts';
    var base = self.server, u = self.username, p = self.password;
    function mapChannels(r, lc) {
      return B.chunkedMap(r.list, function (l) {
        var sid = B.str(l && l.stream_id); if (sid == null) return null;
        return {
          id: 'x' + sid, name: l.name || 'Channel', logo: urlValue(l.stream_icon), group: lc[B.str(l.category_id) || ''] || other,
          streamURL: base + '/live/' + u + '/' + p + '/' + sid + '.' + ext, epgID: l.epg_channel_id || null,
          number: B.int(l.num), catchupDays: B.b178.xtreamDays(l.tv_archive, l.tv_archive_duration)
        };
      }, 0, true);
    }
    /** build 154: TMDB-id uit get_vod_streams/get_series (tmdb of tmdb_id, getal of tekst), anders null. */
    function tmdbField(o) { var t = B.int(o && o.tmdb != null && o.tmdb !== '' ? o.tmdb : o && o.tmdb_id); return t && t > 0 ? t : null; }
    function mapMovies(r, vc) {
      return B.chunkedMap(r.list, function (v) {
        var sid = B.str(v && v.stream_id); if (sid == null) return null;
        var pt = B.parseTitle(v.name || '');
        var added = B.num(v.added);
        var mv = {
          id: 'xv' + sid, title: pt.title, year: B.int(v.year) || pt.year, poster: urlValue(v.stream_icon),
          group: vc[B.str(v.category_id) || ''] || other,
          streamURL: base + '/movie/' + u + '/' + p + '/' + sid + '.' + (v.container_extension || 'mp4'),
          rating: B.num(v.rating), addedAt: added ? added * 1000 : null, xtreamVodID: B.int(sid)
        };
        var vcl = B.clang.parse(v.name);
        if (vcl) mv.cl = vcl;
        var vtm = tmdbField(v);
        if (vtm) mv.tmdb = vtm;
        return mv;
      }, 0, true);
    }
    function mapSeries(r, sc) {
      return B.chunkedMap(r.list, function (s) {
        var sid = B.int(s && s.series_id); if (sid == null) return null;
        var pt = B.parseTitle(s.name || '');
        var y = B.int(s.year) || (s.releaseDate ? B.int(String(s.releaseDate).slice(0, 4)) : null) || pt.year;
        var lm = B.num(s.last_modified);   // build 111: laatst bijgewerkt, voor "Nieuw toegevoegd"
        var se = {
          id: 'xs' + sid, title: pt.title, year: y, poster: urlValue(s.cover), group: sc[B.str(s.category_id) || ''] || other,
          plot: s.plot || null, rating: B.num(s.rating), xtreamSeriesID: sid, episodes: [], addedAt: lm > 0 ? lm * 1000 : null, genres: s.genre || null
        };
        var scl = B.clang.parse(s.name);
        if (scl) se.cl = scl;
        var stm = tmdbField(s);
        if (stm) se.tmdb = stm;
        return se;
      }, 0, true);
    }
    // build 149: alleen de velden die hierboven gebruikt worden (de rest van het antwoord komt nooit in het geheugen)
    var F_LIVE = ['stream_id', 'name', 'stream_icon', 'category_id', 'epg_channel_id', 'num', 'tv_archive', 'tv_archive_duration'];
    // build 154: ook tmdb/tmdb_id (TMDB-id van de server, ook als tekst) voor de inhoudssleutels van gezien en Trakt
    var F_VOD = ['stream_id', 'name', 'stream_icon', 'category_id', 'container_extension', 'rating', 'added', 'year', 'tmdb', 'tmdb_id'];
    var F_SER = ['series_id', 'name', 'cover', 'category_id', 'plot', 'rating', 'last_modified', 'year', 'releaseDate', 'genre', 'tmdb', 'tmdb_id'];
    var hiddenFn = typeof opts.hidden === 'function' ? opts.hidden : null;
    function nOf(m) { var n = 0; for (var k in m) if (B.has(m, k)) n += m[k]; return n; }
    function status(r, n) { return r.failed ? { status: 'failed', count: 0, error: r.error } : { status: (n + nOf(r.skipped)) ? 'ok' : 'empty', count: n + nOf(r.skipped) }; }
    /**
     * build 149: categorieën en lijst tegelijk ophalen; de lijst wordt pas gelezen als de categorieën er zijn, zodat
     * items uit verborgen categorieën (opts.hidden(naam)) niet in het geheugen komen: alleen een telling per categorie.
     * Lezen in een Web Worker (B.getJSONPicked), alleen de nodige velden.
     */
    // build 149: van verborgen items alleen een compacte rij voor het zoeken (id, naam, afbeelding, categorie[, extensie])
    var K_LIVE = ['stream_id', 'name', 'stream_icon', 'category_id'], K_VOD = ['stream_id', 'name', 'stream_icon', 'category_id', 'container_extension'],
      K_SER = ['series_id', 'name', 'cover', 'category_id'];
    // build 225: ophalen en verwerken zijn gesplitst. fetchPart haalt categorieën en lijst op en rekent de vingerafdruk uit
    // (SHA-256, B.b225); parsePart leest de lijst (Worker). Is alles gelijk aan de vorige geslaagde import (opts.prev) en
    // is er een bewaarde catalogus, dan wordt niets gelezen of omgezet (opts.prev is er alleen dan, zie library.js).
    var B25 = B.b225 || null, prev = B25 && opts.prev ? opts.prev : null;
    var cfgP = B25 ? B25.configHash([base, u, p, ext]) : Promise.resolve(null);
    function fetchPart(kind, catAction, listAction) {
      var cp = B25 ? self.listStatusHashed(catAction) : self.listStatus(catAction);
      var tp = B.http(self.api(listAction), { timeout: 120000, noJSON: true }).then(function (r) {
        if (r.status < 200 || r.status >= 300) return { e: B.httpError(r) };
        var t = r.text; r.text = '';
        return { t: t };
      }, function (e) { return { e: e }; });
      return cp.then(function (rc) {
        var cm = catMap(rc.list, other), skip = null;
        if (hiddenFn) {
          skip = {};
          Object.keys(cm).forEach(function (id) { if (hiddenFn(cm[id])) skip[id] = true; });
        }
        return tp.then(function (x) {
          var part = { kind: kind, cm: cm, skip: skip, x: x, same: false, hash: null };
          if (!B25 || x.e || rc.failed || rc.text == null) return part;
          // de hash van de tekst rekent door terwijl de lijst al gelezen wordt (alleen met een vorig record wachten we erop)
          var hp = B25.partHash(rc.text, x.t, B25.signature(skip));
          if (!prev) { part.hashP = hp; return part; }
          return Promise.all([hp, cfgP]).then(function (r) {
            part.hash = r[0];
            part.same = !!(r[0] && r[1] && prev.v === B25.VERSION && prev.cfg === r[1] && B25.samePart(prev.k && prev.k[kind], r[0]));
            return part;
          });
        });
      });
    }
    function parsePart(part, fields, keep) {
      var cm = part.cm, skip = part.skip;
      return Promise.resolve().then(function () {
        if (part.x.e) throw part.x.e;
        var t = part.x.t; part.x.t = null;
        return B.parsePicked(t, { fields: fields, cat: 'category_id', skip: skip, keep: skip ? keep : null });
      }).then(function (r) {
        var sk = {};
        Object.keys(r.skipped || {}).forEach(function (id) { var g = cm[id] || other; sk[g] = (sk[g] || 0) + r.skipped[id]; });
        // compacte rij: categorie-id → naam (de kolom op index 3)
        var hid = r.hidden || [];
        for (var hi = 0; hi < hid.length; hi++) hid[hi][3] = cm[hid[hi][3] == null ? '' : String(hid[hi][3])] || other;
        return { map: cm, list: { list: r.list, failed: false, skipped: sk, hidden: hid } };
      }, function (e) { return { map: cm, list: { list: [], failed: true, error: errCode(e), skipped: {} } }; }).then(function (r) {
        return Promise.resolve(part.hashP || part.hash).then(function (h) { r.hash = h || null; return r; });
      });
    }
    // Is alles gelijk? Pas bekend als alle drie de soorten binnen zijn; één die afwijkt (of mislukt) beslist meteen "nee"
    // zodat het lezen zonder wachten begint. Blijven zenders en films gelijk en komen de series niet binnen, dan na LATE_MS ook "nee".
    var verdictOn, verdict = new Promise(function (r) { verdictOn = r; }), got = {}, nGot = 0, holdTimedOut = false;
    function note(part) {
      got[part.kind] = part; nGot++;
      if (!part.same) verdictOn(false);
      else if (nGot === 3) verdictOn(true);
      else if (got.live && got.movie && got.live.same && got.movie.same && !got.series) {
        setTimeout(function () { if (!got.series) holdTimedOut = true; verdictOn(false); }, LATE_MS);
      }
    }
    function run(kind, catAction, listAction, fields, keep) {
      return fetchPart(kind, catAction, listAction).then(function (part) {
        note(part);
        if (!part.same) return parsePart(part, fields, keep);
        return verdict.then(function (v) { return v ? { skip: true, part: part } : parsePart(part, fields, keep); });
      });
    }
    var main = Promise.all([run('live', 'get_live_categories', 'get_live_streams', F_LIVE, K_LIVE), run('movie', 'get_vod_categories', 'get_vod_streams', F_VOD, K_VOD)]);
    var ser = run('series', 'get_series_categories', 'get_series', F_SER, K_SER);
    var late = false;
    var serOrLate = main.then(function () {
      return Promise.race([ser, new Promise(function (r) { setTimeout(function () { r(null); }, holdTimedOut ? 0 : LATE_MS); })]);
    });
    return Promise.all([main, serOrLate]).then(function (x) {
      var lv = x[0][0], vv = x[0][1], rs = x[1];
      // build 225: alles gelijk aan de vorige import: niets omzetten, de aanroeper laat de bewaarde catalogus staan
      if (lv.skip && vv.skip && rs && rs.skip) { lv.part.x.t = vv.part.x.t = rs.part.x.t = null; return cfgP.then(function () { return { unchanged: true, hash: prev }; }); }
      // een soort die bleef staan terwijl een andere afweek (kan niet voorkomen; vangnet): alsnog lezen
      var fix = [[lv, F_LIVE, K_LIVE], [vv, F_VOD, K_VOD], [rs, F_SER, K_SER]].map(function (a) { return a[0] && a[0].skip ? parsePart(a[0].part, a[1], a[2]) : a[0]; });
      return Promise.all(fix).then(function (y) { return build(y[0], y[1], y[2]); });
    });
    function build(lv, vv, rs) {
      var lib = { channels: [], movies: [], series: [], epg: {}, fetch: {}, skipped: { live: lv.list.skipped, movie: vv.list.skipped, series: {} } };
      // build 149: zoekindex van de verborgen categorieën (compacte rijen; setBig bewaart ze in stukken)
      lib.hiddenLive = lv.list.hidden || []; lib.hiddenMovies = vv.list.hidden || []; lib.hiddenSeries = [];
      if (opts.onPhase) opts.onPhase('parse');
      return B.task.run('parse', function () {
        return mapChannels(lv.list, lv.map).then(function (c) { lib.channels = c; return mapMovies(vv.list, vv.map); }).then(function (m) {
          lib.movies = m;
          lib.fetch.live = status(lv.list, lib.channels.length);
          lib.fetch.movie = status(vv.list, lib.movies.length);
          if (!rs) {
            late = true;
            lib.fetch.series = { status: 'failed', count: 0, error: 'timeout' };
            return;
          }
          lib.skipped.series = rs.list.skipped; lib.hiddenSeries = rs.list.hidden || [];
          return mapSeries(rs.list, rs.map).then(function (se) { lib.series = se; lib.fetch.series = status(rs.list, se.length); });
        });
      }).then(function () {
        if (late && opts.onLateSeries) {
          ser.then(function (rs2) {
            if (!rs2 || rs2.skip) return;
            return mapSeries(rs2.list, rs2.map).then(function (se) { opts.onLateSeries(se, status(rs2.list, se.length), rs2.list.skipped); });
          }).catch(B.noop);
        }
        // build 225: vingerafdruk van deze import, alleen als alles gelukt is (geen mislukte lijst, series op tijd); onzichtbaar
        // aan de lijst (niet bewaard), de aanroeper bewaart hem pas na het bewaren van de catalogus (B.b225.commit)
        if (B25 && !late && rs && !lv.list.failed && !vv.list.failed && !rs.list.failed && lv.hash && vv.hash && rs.hash) {
          return cfgP.then(function (cfg) {
            var rec = B25.makeRecord(cfg, { live: lv.hash, movie: vv.hash, series: rs.hash });
            if (rec) try { Object.defineProperty(lib, '_hash', { value: rec, enumerable: false, configurable: true }); } catch (e) { /* stil */ }
            return lib;
          });
        }
        return lib;
      });
    }
  };
  /** Afleveringen per seizoen: {"1": [...]} of een lijst met lijsten (zoals episodeGroups op Android). */
  function episodeGroups(info) {
    var eps = info && info.episodes;
    if (!eps) return [];
    if (Array.isArray(eps)) {
      return eps.map(function (v, i) {
        if (Array.isArray(v)) return [String(i + 1), v];
        return [String((v && v.season) || i + 1), [v]];
      });
    }
    return Object.keys(eps).map(function (k) {
      var v = eps[k];
      if (Array.isArray(v)) return [k, v];
      if (v && typeof v === 'object') {
        return [k, Object.keys(v).sort(function (a, b) { return (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0); }).map(function (x) { return v[x]; })];
      }
      return [k, []];
    });
  }
  Xtream.prototype.seriesInfo = function (series) {
    if (series.xtreamSeriesID == null) return Promise.resolve(null);
    return B.getJSON(this.api('get_series_info', [['series_id', String(series.xtreamSeriesID)]]), null, 45000);
  };
  Xtream.prototype.episodes = function (series) {
    var self = this;
    return this.seriesInfo(series).then(function (info) {
      if (!info) return { episodes: [], info: null };
      var out = [], seen = {};
      episodeGroups(info).forEach(function (g) {
        g[1].forEach(function (e) {
          if (!e) return;
          var eid = B.str(e.id != null ? e.id : e.stream_id);
          if (eid == null || seen[eid]) return;
          seen[eid] = true;
          var i = e.info || {};
          out.push({
            id: 'xe' + eid, seriesID: series.id, season: B.int(e.season) || B.int(g[0]) || 1, number: B.int(e.episode_num) || 0,
            title: e.title || e.name || L('Episode'),
            streamURL: self.server + '/series/' + self.username + '/' + self.password + '/' + eid + '.' + (e.container_extension || 'mp4'),
            still: urlValue(i.movie_image), plot: i.plot || null, durationSeconds: B.int(i.duration_secs)
          });
        });
      });
      out.sort(function (a, b) { return a.season - b.season || a.number - b.number; });
      return { episodes: out, info: info.info || null };
    });
  };
  Xtream.prototype.vodInfo = function (vodID) {
    return B.getJSON(this.api('get_vod_info', [['vod_id', String(vodID)]]), null, 30000).then(function (j) { return (j && j.info) || null; });
  };
  /**
   * Terugkijken (tv_archive): /timeshift/<user>/<pw>/<minuten>/<jjjj-mm-dd:uu-mm>/<id>.ts (= XtreamClient.catchupURL).
   * Build 178: de tijd in de tijdzone van de server (server_info.timezone; onbekend = die van het apparaat).
   */
  Xtream.prototype.catchupURL = function (ch, start, end) {
    if (!/^x\d/.test(String(ch.id))) return null;
    return B.b178.xtreamURL(this.server, this.username, this.password, String(ch.id).slice(1), start, end,
      P.serverTZ.get(this.server, this.username));
  };
  /** Build 178: de gids van één zender met archief (get_simple_data_table, met has_archive); [] bij een fout. */
  Xtream.prototype.archiveEPG = function (ch) {
    if (!/^x\d/.test(String(ch.id))) return Promise.resolve([]);
    var key = ch.epgID || ch.id;
    return B.getJSON(this.api('get_simple_data_table', [['stream_id', String(ch.id).slice(1)]]), null, 20000).then(function (j) {
      return B.b178.simpleTable(j).map(function (p) {
        return { channelID: key, title: p.title, description: p.description, start: p.start, end: p.end, archive: p.archive };
      });
    }, function () { return []; });
  };
  Xtream.prototype.xmltvURL = function () {
    return B.query(this.server + '/xmltv.php', [['username', this.username], ['password', this.password]]);
  };
  Xtream.prototype.shortEPG = function (streamID) {
    return B.getJSON(this.api('get_short_epg', [['stream_id', String(streamID)], ['limit', '4']]), null, 15000).then(function (j) {
      var list = (j && j.epg_listings) || [];
      return list.map(function (p) {
        var s = B.num(p.start_timestamp), e = B.num(p.stop_timestamp);
        if (!s || !e) return null;
        return { title: decodeB64(p.title), description: decodeB64(p.description), start: s * 1000, end: e * 1000 };
      }).filter(Boolean);
    });
  };
  function decodeB64(s) {
    if (!s) return '';
    try { return decodeURIComponent(escape(atob(s))); } catch (e) { return String(s); }
  }
  P.Xtream = Xtream;

  /**
   * Build 83: wat de server over zichzelf zegt (player_api.php zonder action): user_info.allowed_output_formats
   * (bv. ["m3u8","ts","rtmp"]), max_connections en server_info. Eén keer per server per sessie; null bij een fout.
   */
  var xinfo = {};
  Xtream.prototype.serverInfo = function () {
    var k = this.server + '|' + this.username;
    if (xinfo[k]) return xinfo[k];
    xinfo[k] = B.getJSON(this.api(), null, 15000).then(function (r) {
      var ui = (r && r.user_info) || {}, si = (r && r.server_info) || {};
      var f = ui.allowed_output_formats;
      if (typeof f === 'string') { try { f = JSON.parse(f); } catch (e) { f = f.split(/[\s,]+/); } }
      return {
        formats: Array.isArray(f) ? f.map(function (x) { return String(x).toLowerCase(); }) : null,
        maxConnections: B.int(ui.max_connections), activeConnections: B.int(ui.active_cons),
        status: ui.status || null, protocol: si.server_protocol || null
      };
    }).catch(function () { delete xinfo[k]; return null; });
    return xinfo[k];
  };

  /**
   * HLS-varianten van een Xtream-film of -aflevering (/movie|series/<user>/<pw>/<id>.<ext>): veel panels leveren
   * dezelfde titel ook als .m3u8 (ze knippen of remuxen hem dan zelf, soms met transcoderen). Volgorde: dezelfde
   * map met .m3u8, daarna /hls/<user>/<pw>/<id>.m3u8 (enkele panels). Geen HLS bij allowed_output_formats zonder
   * m3u8. Resultaat: [{url, kind}] (leeg als de URL geen Xtream-VOD-adres is).
   */
  P.vodHlsCandidates = function (url, info) {
    var m = /^(https?:\/\/[^/?#]+)((?:\/[^/?#]+)*?)\/(movie|series)\/([^/?#]+)\/([^/?#]+)\/(\d+)\.([a-z0-9]{2,5})(\?.*)?$/i.exec(String(url || ''));
    if (!m || /^m3u8?$/i.test(m[7])) return [];
    if (info && info.formats && info.formats.length && info.formats.indexOf('m3u8') < 0) return [];
    var root = m[1] + m[2], cred = '/' + m[4] + '/' + m[5] + '/', q = m[8] || '';
    return [
      { url: root + '/' + m[3] + cred + m[6] + '.m3u8' + q, kind: m[3] },
      { url: root + '/hls' + cred + m[6] + '.m3u8' + q, kind: 'hls' }
    ];
  };

  // MARK: Stalker / MAC-portal (= StalkerClient.kt; op de tv kan de browser geen Cookie-header zetten,
  // daarom gaat het MAC-adres ook als parameter mee — niet elk portal accepteert dat)

  function Stalker(source) {
    var p = B.normalizedServer(source.serverURL);
    if (/\/c$/.test(p)) p = p.slice(0, -2);
    this.portal = p;
    this.mac = String(source.macAddress || '').toUpperCase();
    this.endpoint = null;
    this.token = null;
  }
  Stalker.prototype.headers = function () {
    var h = {
      'X-User-Agent': 'Model: MAG250; Link: WiFi',
      'Cookie': 'mac=' + this.mac + '; stb_lang=en; timezone=Europe/Amsterdam'
    };
    if (this.token) h.Authorization = 'Bearer ' + this.token;
    return h;
  };
  Stalker.prototype.url = function (q, base) {
    var b = base || this.endpoint;
    return B.query(b, q.concat([['JsHttpRequest', '1-xml'], ['mac', this.mac]]));
  };
  Stalker.prototype.js = function (u) {
    return B.getJSON(u, this.headers(), 45000).then(function (j) { return j ? j.js : null; });
  };
  Stalker.prototype.connect = function () {
    var self = this;
    var cands = [this.portal + '/portal.php', this.portal + '/server/load.php', this.portal + '/stalker_portal/server/load.php', this.portal + '/c/portal.php'];
    var i = 0;
    function next() {
      if (i >= cands.length) throw new Error(L("Couldn't connect to the portal. Check the portal URL and MAC address."));
      var base = cands[i++];
      self.token = null;
      return self.js(self.url([['type', 'stb'], ['action', 'handshake'], ['token', '']], base)).then(function (js) {
        var t = js && js.token;
        if (!t) return next();
        self.endpoint = base; self.token = t;
        return self.js(self.url([['type', 'stb'], ['action', 'get_profile'], ['hd', '1']])).catch(B.noop);
      }, function () { return next(); });
    }
    return next();
  };
  function directURL(cmd) {
    if (!cmd) return null;
    var c = String(cmd);
    ['ffmpeg ', 'ffrt ', 'auto '].forEach(function (p) { if (c.indexOf(p) === 0) c = c.slice(p.length); });
    c = c.trim();
    if (!/^http/i.test(c) || c.indexOf('localhost') >= 0) return null;
    return c;
  }
  Stalker.prototype.library = function () {
    var self = this;
    var other = L('Other');
    var lib = { channels: [], movies: [], series: [], epg: {} };
    return (this.token ? Promise.resolve() : this.connect()).then(function () {
      return Promise.all([
        self.js(self.url([['type', 'itv'], ['action', 'get_genres']])).catch(function () { return []; }),
        self.js(self.url([['type', 'itv'], ['action', 'get_all_channels']])).catch(function () { return null; })
      ]);
    }).then(function (r) {
      var gMap = {};
      items(r[0]).forEach(function (g) { if (g && g.id != null && !B.has(gMap, String(g.id))) gMap[String(g.id)] = g.title || other; });
      var chans = (r[1] && r[1].data) || [];
      lib.liveFailed = r[1] == null;
      lib.channels = chans.filter(function (c) { return c && c.id != null; }).map(function (c) {
        return {
          id: 'st' + c.id, name: c.name || 'Channel', logo: urlValue(c.logo), group: gMap[String(c.tv_genre_id || '')] || other,
          streamURL: directURL(c.cmd), epgID: c.xmltv_id || null, number: B.int(c.number),
          catchupDays: B.b178.stalkerDays(c.tv_archive != null ? c.tv_archive : c.archive, c.tv_archive_duration), stalkerCmd: c.cmd || null
        };
      });
      return self.js(self.url([['type', 'vod'], ['action', 'get_categories']])).catch(function () { return []; });
    }).then(function (cats) {
      cats = items(cats).filter(function (c) { return c && c.id != null && String(c.id) !== '*'; }).slice(0, 40);
      var chain = Promise.resolve();
      cats.forEach(function (cat) {
        chain = chain.then(function () {
          return self.js(self.url([['type', 'vod'], ['action', 'get_ordered_list'], ['category', String(cat.id)], ['p', '1'], ['sortby', 'added']]))
            .then(function (js) {
              ((js && js.data) || []).forEach(function (v) {
                if (!v || v.id == null) return;
                var pt = B.parseTitle(v.name || '');
                if (B.int(v.is_series) === 1) {
                  lib.series.push({ id: 'sts' + v.id, title: pt.title, year: B.int(v.year) || pt.year, poster: urlValue(v.screenshot_uri),
                    group: cat.title || L('Series'), plot: v.description || null, rating: B.num(v.rating_imdb), episodes: [], cl: B.clang.parse(v.name) || undefined });
                } else {
                  lib.movies.push({ id: 'stv' + v.id, title: pt.title, year: B.int(v.year) || pt.year, poster: urlValue(v.screenshot_uri),
                    group: cat.title || L('Movies'), rating: B.num(v.rating_imdb), plot: v.description || null, stalkerCmd: v.cmd || null, cl: B.clang.parse(v.name) || undefined });
                }
              });
            }, B.noop);
        });
      });
      return chain;
    }).then(function () {
      // build 147 (diagnose): per soort de uitkomst
      lib.fetch = {
        live: lib.liveFailed ? { status: 'failed', count: 0, error: 'error' } : { status: lib.channels.length ? 'ok' : 'empty', count: lib.channels.length },
        movie: { status: lib.movies.length ? 'ok' : 'empty', count: lib.movies.length }, series: { status: lib.series.length ? 'ok' : 'empty', count: lib.series.length }
      };
      delete lib.liveFailed;
      return lib;
    });
  };
  Stalker.prototype.createLink = function (cmd, live) {
    var self = this;
    return (this.token ? Promise.resolve() : this.connect()).then(function () {
      return self.js(self.url([['type', live ? 'itv' : 'vod'], ['action', 'create_link'], ['cmd', cmd], ['forced_storage', 'undefined'], ['disable_ad', '0']]));
    }).then(function (js) { return directURL(js && js.cmd); });
  };
  /**
   * Terugkijken op een MAC-portal: het programma in het archief zoeken (epg get_simple_data_table) en daarvoor
   * een tv_archive-link maken. Lukt dat niet, dan de live-link met ?utc=…&lutc=… (Flussonic-stijl, veel portals).
   */
  Stalker.prototype.archiveLink = function (ch, start, end) {
    var self = this;
    var cid = String(ch.id).replace(/^st/, '');
    var d = new Date(start);
    var day = d.getFullYear() + '-' + B.pad2(d.getMonth() + 1) + '-' + B.pad2(d.getDate());
    function fallback() {
      if (!ch.stalkerCmd) return null;
      return self.createLink(ch.stalkerCmd, true).then(function (u) {
        if (!u) return null;
        return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'utc=' + Math.floor(start / 1000) + '&lutc=' + Math.floor(Date.now() / 1000);
      }, function () { return null; });
    }
    return (this.token ? Promise.resolve() : this.connect()).then(function () {
      var found = null, page = 1;
      function next() {
        return self.js(self.url([['type', 'epg'], ['action', 'get_simple_data_table'], ['ch_id', cid], ['date', day], ['p', String(page)]])).then(function (js) {
          var list = (js && js.data) || [];
          for (var i = 0; i < list.length; i++) {
            var s = B.num(list[i].start_timestamp) * 1000;
            if (Math.abs(s - start) <= 5 * 60000 && (B.int(list[i].mark_archive) === 1 || list[i].mark_archive === true)) { found = list[i]; break; }
          }
          var total = B.int(js && js.total_items) || 0, per = B.int(js && js.max_page_items) || list.length || 1;
          if (!found && list.length && page * per < total && page < 6) { page++; return next(); }
          return found;
        }, function () { return null; });
      }
      return next();
    }).then(function (prog) {
      if (!prog || prog.id == null) return fallback();
      return self.js(self.url([['type', 'tv_archive'], ['action', 'create_link'], ['cmd', 'auto /media/' + prog.id + '.mpg'], ['forced_storage', 'undefined'], ['disable_ad', '0']]))
        .then(function (js) { return directURL(js && js.cmd) || fallback(); }, fallback);
    }, fallback);
  };
  P.Stalker = Stalker;

  // MARK: XMLTV (tekst doorlopen zonder DOM: grote gidsen passen anders niet in het geheugen van de tv)

  function xmlDate(s) {
    if (!s) return null;
    var m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/.exec(String(s).trim());
    if (!m) return null;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
    if (m[7]) {
      var sign = m[7].charAt(0) === '-' ? -1 : 1;
      var off = (parseInt(m[7].slice(1, 3), 10) * 60 + parseInt(m[7].slice(3, 5), 10)) * 60000;
      t -= sign * off;
    }
    return t;
  }
  function unxml(s) {
    return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
      .replace(/&amp;/g, '&').trim();
  }
  var attrRes = {};
  function attr(tag, name) {
    var re = attrRes[name] || (attrRes[name] = new RegExp('\\s' + name + '="([^"]*)"'));
    var m = re.exec(tag);
    return m ? unxml(m[1]) : null;
  }
  /** Build 197: <icon src="..."/> van een programma (afbeelding); alleen http(s), anders null. */
  function iconSrc(block) {
    var i = block.indexOf('<icon');
    if (i < 0) return null;
    var e = block.indexOf('>', i);
    if (e < 0) return null;
    var u = attr(block.substring(i, e), 'src');
    return u && /^https?:\/\//i.test(u) && u.length <= 600 ? u : null;
  }
  P.iconSrc = iconSrc;
  function inner(block, tag) {
    var i = block.indexOf('<' + tag);
    if (i < 0) return null;
    var s = block.indexOf('>', i);
    var e = block.indexOf('</' + tag + '>', s);
    if (s < 0 || e < 0) return null;
    return unxml(block.substring(s + 1, e));
  }
  /**
   * Doorlopende XMLTV-lezer: stukken tekst erin (push), complete <programme>-blokken eruit.
   * wanted: {kanaal-id in kleine letters: ondergrens in ms} (leeg = alles, 3 uur terug); bovengrens 36 uur vooruit.
   * Zo hoeft een grote (uitgepakte) gids nooit in z'n geheel als één string in het geheugen.
   */
  function XMLTVReader(wanted) {
    this.now = Date.now();
    this.lower = this.now - 3 * 3600000;
    this.upper = this.now + (B.b178 ? B.b178.MAX_AHEAD : 7) * 86400000;   // build 178: tot 7 dagen vooruit (was 36 uur)
    this.want = wanted && Object.keys(wanted).length ? wanted : null;
    this.out = {};
    this.buf = '';
    this.count = 0;
  }
  XMLTVReader.prototype.push = function (text) {
    var buf = this.buf ? this.buf + text : text;
    var pos = 0, keep = -1;
    while (true) {
      var i = buf.indexOf('<programme', pos);
      if (i < 0) break;
      var tagEnd = buf.indexOf('>', i);
      if (tagEnd < 0) { keep = i; break; }
      var selfClosing = buf.charAt(tagEnd - 1) === '/';
      var end = selfClosing ? tagEnd : buf.indexOf('</programme>', tagEnd);
      if (end < 0) { keep = i; break; }
      var tag = buf.substring(i, tagEnd);
      pos = selfClosing ? tagEnd + 1 : end + 12;
      var ch = attr(tag, 'channel');
      if (!ch) continue;
      var key = ch.toLowerCase();
      var low = this.lower;
      if (this.want) {
        if (!B.has(this.want, key)) continue;
        if (typeof this.want[key] === 'number') low = Math.min(low, this.want[key]);
      }
      var s = xmlDate(attr(tag, 'start')), e = xmlDate(attr(tag, 'stop'));
      if (s == null || e == null || e < low || s > this.upper) continue;
      var block = selfClosing ? '' : buf.substring(tagEnd + 1, end);
      var prog = { title: inner(block, 'title') || '', description: inner(block, 'desc') || '', start: s, end: e };
      var img = iconSrc(block);
      if (img) prog.image = img;   // build 197: programma-afbeelding (oude caches hebben het veld niet: compatibel)
      (this.out[key] = this.out[key] || []).push(prog);
      this.count++;
    }
    // onvolledig laatste blok bewaren; anders alleen een staartje (een '<programme' kan over de grens vallen)
    if (keep >= 0) this.buf = buf.substring(keep);
    else this.buf = buf.length - pos > 12 ? buf.substring(buf.length - 12) : buf.substring(pos);
  };
  XMLTVReader.prototype.finish = function () {
    var out = this.out;
    for (var k in out) if (B.has(out, k)) out[k].sort(function (a, b) { return a.start - b.start; });
    this.buf = '';
    return out;
  };
  /** build 148: zelfde als finish(), maar per zender in stukjes (12k zenders × 36 uur hield de hoofdthread ~140 ms vast). */
  XMLTVReader.prototype.finishChunked = function () {
    var out = this.out, keys = Object.keys(out);
    this.buf = '';
    var by = function (a, b) { return a.start - b.start; };
    return B.chunked(keys, function (k) { out[k].sort(by); }, 8).then(function () { return out; });
  };
  P.XMLTVReader = XMLTVReader;

  /** XMLTV-tekst → {kanaal-id: [programma's]} in één keer (tests en kleine gidsen). */
  P.parseXMLTV = function (text, wanted) {
    var r = new XMLTVReader(wanted);
    r.push(text);
    return r.finish();
  };

  /**
   * Gids laden: binair ophalen; gzip (.xml.gz, 1f 8b) in stukken uitpakken met pako, de tekst in stukken
   * decoderen (TextDecoder) en meteen doorlezen. Tussen de stukken krijgt de afstandsbediening voorrang.
   */
  /**
   * Build 178: tijdzone van een Xtream-server (server_info.timezone bij het inloggen), per server en gebruiker in het
   * geheugen en in localStorage (sleutel gehasht, alleen de naam van de tijdzone). Onbekend = die van het apparaat.
   */
  P.serverTZ = (function () {
    var mem = {};
    function key(server, user) { return 'xtreamTZ.' + B.stableHash(String(server) + '|' + String(user)); }
    function valid(n) { try { new Intl.DateTimeFormat('en-US', { timeZone: n }); return true; } catch (e) { return false; } }
    return {
      store: function (server, user, name) {
        var n = String(name || '').trim();
        if (!n || !valid(n)) return;
        mem[key(server, user)] = n;
        try { localStorage.setItem('bingr.' + key(server, user), n); } catch (e) { /* stil */ }
      },
      get: function (server, user) {
        var k = key(server, user);
        if (mem[k]) return mem[k];
        var n = null;
        try { n = localStorage.getItem('bingr.' + k); } catch (e) { /* stil */ }
        if (n && valid(n)) { mem[k] = n; return n; }
        try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
      }
    };
  })();

  P.loadXMLTV = function (url, wanted) {
    return B.http(url, { timeout: 180000, binary: true }).then(function (r) {
      if (r.status < 200 || r.status >= 300 || !r.buffer || !r.buffer.byteLength) return {};
      return P.readXMLTVBuffer(r.buffer, wanted);
    }, function () { return {}; });
  };
  P.readXMLTVBuffer = function (buffer, wanted) {
    var bytes = new Uint8Array(buffer);
    var reader = new XMLTVReader(wanted);
    var gz = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
    var dec = makeDecoder();
    // build 147: kleinere stukken (gzip pakt ~10× uit): elke stap blijft zo onder ~50 ms, ook op een trage tv of telefoon
    var CHUNK = gz ? 4 * 1024 : 32 * 1024;
    var tid = B.task.begin('guide_parse');
    return new Promise(function (resolve0) {
      function resolve(v) { B.task.end(tid); resolve0(v); }
      var inflator = null, failed = false;
      if (gz) {
        if (!window.pako || !window.pako.Inflate) { resolve({}); return; }
        inflator = new window.pako.Inflate();
        inflator.onData = function (chunk) { reader.push(dec.decode(chunk, true)); };
        inflator.onEnd = function (status) { if (status !== 0) failed = true; };
      }
      var off = 0;
      function step() {
        var t0 = Date.now();
        try {
          while (off < bytes.length && Date.now() - t0 < 8) {
            var part = bytes.subarray(off, Math.min(bytes.length, off + CHUNK));
            off += part.length;
            if (inflator) {
              inflator.push(part, off >= bytes.length);
              if (inflator.err) { failed = true; break; }
            } else reader.push(dec.decode(part, true));
          }
        } catch (e) { failed = true; }
        if (failed || off >= bytes.length) {
          try { reader.push(dec.decode(new Uint8Array(0), false)); } catch (e) { /* stil */ }
          bytes = null;
          reader.finishChunked().then(resolve, function () { resolve({}); });
          return;
        }
        setTimeout(step, Date.now() - B.lastKeyAt < 250 ? 24 : 0);
      }
      step();
    });
  };
  /** UTF-8-decoder; TextDecoder als die er is, anders een eenvoudige eigen versie. */
  function makeDecoder() {
    if (window.TextDecoder) {
      var td = new window.TextDecoder('utf-8');
      return { decode: function (u8, more) { return td.decode(u8, { stream: !!more }); } };
    }
    var rest = [];
    return {
      decode: function (u8) {
        var s = '';
        var all = rest.length ? rest.concat(Array.prototype.slice.call(u8)) : u8;
        var n = all.length, i = 0;
        // onvolledig teken aan het eind bewaren
        var cut = n;
        for (var b = Math.max(0, n - 3); b < n; b++) {
          var c = all[b];
          var need = c >= 0xf0 ? 4 : c >= 0xe0 ? 3 : c >= 0xc0 ? 2 : 1;
          if (need > 1 && b + need > n) { cut = b; break; }
        }
        rest = Array.prototype.slice.call(all, cut);
        var chunk = [];
        for (i = 0; i < cut; i += 8192) chunk.push(String.fromCharCode.apply(null, Array.prototype.slice.call(all, i, Math.min(cut, i + 8192))));
        try { s = decodeURIComponent(escape(chunk.join(''))); } catch (e) { s = chunk.join(''); }
        return s;
      }
    };
  }
})();
