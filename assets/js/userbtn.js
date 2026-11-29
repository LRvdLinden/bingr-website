// Poppetje rechtsboven → Mijn Bingr (bingr.online/account).
// Ingelogd: de afbeelding van het hoofdprofiel (eigen foto, figuurtje of icoon met kleur); anders de eerste letter.
(function () {
  var base = (document.currentScript && document.currentScript.dataset.base) || "";
  var CFG = window.BINGR_SUPABASE || { url: "https://vjewsncmsxmhmhnoxwqx.supabase.co", anonKey: "sb_publishable_lpIup6Omq5kW2k3oICGZ4g_HPGac5A3" };
  var ICON = {
    "tv": '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 2l3 4 3-4"/>',
    "globe": '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.7 5.7 3.7 9s-1.2 6.3-3.7 9c-2.5-2.7-3.7-5.7-3.7-9S9.5 5.7 12 3z"/>',
    "sportscourt": '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4 2.9-1.5 4.7h-5L8 10.4z"/><path d="M12 3v4.5M16 10.4l4.3-1.4M14.5 15.1l2.7 3.7M9.5 15.1l-2.7 3.7M8 10.4L3.7 9"/>',
    "crown": '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
    "flame": '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.2 1.5 1 2.3 2 2.5C11 8.5 11 5.5 12 3z"/>',
    "film": '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    "popcorn": '<path d="M5 10h14l-1.8 11H6.8z"/><path d="M9 10l.6 11M15 10l-.6 11"/><circle cx="8" cy="7" r="2.3"/><circle cx="12" cy="5.5" r="2.5"/><circle cx="16" cy="7" r="2.3"/>',
    "star": '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z" fill="currentColor"/>',
    "gamecontroller": '<rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4M15.5 11.5v.01M18 13.5v.01"/>',
    "moon.stars": '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
    "bolt": '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
    "heart": '<path d="M12 20s-7-4.4-9-8.6C1.5 8.2 3.5 5 6.7 5c2 0 3.4 1.1 4.3 2.4h2C13.9 6.1 15.3 5 17.3 5c3.2 0 5.2 3.2 3.7 6.4-2 4.2-9 8.6-9 8.6z"/>',
    "waveform.path.ecg": '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.5"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.5"/>',
    "hare": '<circle cx="6.5" cy="10" r="1.8"/><circle cx="10" cy="6" r="1.8"/><circle cx="14" cy="6" r="1.8"/><circle cx="17.5" cy="10" r="1.8"/><path d="M12 11.5c-3 0-5.5 3-5.5 5.3 0 2 1.7 2.7 3 2.2 1-.4 1.6-.6 2.5-.6s1.5.2 2.5.6c1.3.5 3-.2 3-2.2 0-2.3-2.5-5.3-5.5-5.3z"/>',
    "forward": '<path d="M12 2.5c3.5 2 5.5 6 5 11l-2.5 2.5h-5L7 13.5c-.5-5 1.5-9 5-11z"/><circle cx="12" cy="9.5" r="1.6"/><path d="M7 14l-3 3.5 3.5-.5M17 14l3 3.5-3.5-.5M10 18.5L12 22l2-3.5"/>',
    "sparkle": '<path d="M12 3l1.8 4.9L19 9.7l-4.9 1.8L12 16.5l-1.8-4.9L5 9.7l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    "link": '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    "bubble.left": '<path d="M4 5h16v11H10l-4.5 4V16H4z"/>',
    "wifi": '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.7 16a5 5 0 0 1 6.6 0M12 19.5v.01"/>',
    "umbrella": '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v6.5a2 2 0 0 1-4 0M12 3v1"/>',
    "play": '<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>',
    "book.closed": '<path d="M5 3.5h12.5A1.5 1.5 0 0 1 19 5v15H6.5A1.5 1.5 0 0 1 5 18.5z"/><path d="M5 18.5A1.5 1.5 0 0 1 6.5 17H19"/>',
    "person": '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    "paintbrush": '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><path d="M7.5 11v.01M10 7.5v.01M14.5 7.5v.01"/>'
  };
  // build 197: nergens emoji; oude waarden (emoji in het profiel) worden naar een symboolnaam omgezet
  var LEGACY = [[0x1F4FA,"tv"],[0x1F310,"globe"],[0x26BD,"sportscourt"],[0x1F451,"crown"],[0x1F525,"flame"],[0x1F3AC,"film"],[0x1F37F,"popcorn"],[0x2B50,"star"],
    [0x1F3AE,"gamecontroller"],[0x1F319,"moon.stars"],[0x26A1,"bolt"],[0x2764,"heart"],[0x1F3A7,"waveform.path.ecg"],[0x1F3B5,"waveform.path.ecg"],[0x1F430,"hare"],
    [0x1F981,"hare"],[0x1F43C,"hare"],[0x1F680,"forward"],[0x1F308,"sparkle"],[0x1F984,"sparkle"],[0x1F517,"link"],[0x1F4AC,"bubble.left"],[0x1F4F6,"wifi"],
    [0x2602,"umbrella"],[0x25B6,"play"],[0x1F4D5,"book.closed"],[0x1F9F8,"person"],[0x1F3AD,"paintbrush"],[0x1F3C6,"crown"],[0x2615,"heart"]];
  function canon(sym, emoji) {
    var v = sym ? String(sym) : "";
    if (!v && emoji) v = String(emoji);
    if (!v) return "tv";
    if (Object.prototype.hasOwnProperty.call(ICON, v)) return v;
    var cp = v.codePointAt(0);
    for (var i = 0; i < LEGACY.length; i++) if (LEGACY[i][0] === cp) return LEGACY[i][1];
    return "tv";
  }
  // SVG-tekst van het symbool (vaste, eigen paden: nooit gebruikersinvoer)
  function symSvg(sym, emoji) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="1em" height="1em">' + ICON[canon(sym, emoji)] + "</svg>";
  }
  window.BingrSym = { canonical: canon, svg: symSvg };
  var PAL = [["#E50914","#7A0008"],["#2563EB","#1E1B4B"],["#10B981","#064E3B"],["#F59E0B","#9A3412"],["#A855F7","#3B0764"],["#EC4899","#831843"],["#14B8A6","#0C4A6E"],["#64748B","#0F172A"]];
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function session() {
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)) return JSON.parse(localStorage.getItem(k)); } } catch (e) {}
    return null;
  }
  // tekent de avatar in een element (rond, vult het element)
  // build 94: met DOM-elementen in plaats van innerHTML: emoji, figuurtje en foto komen uit profielgegevens die de
  // gebruiker zelf kan aanpassen, en mogen nooit als HTML gelezen worden
  function img(src) {
    var i = document.createElement("img"); i.src = src; i.alt = "";
    i.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:50%"; return i;
  }
  function paint(el, email) {
    var c = null; try { c = JSON.parse(ls("bingr.mainAvatar") || "null"); } catch (e) {}
    var letter = (email || "?").charAt(0).toUpperCase();
    var mine = c && typeof c === "object" && c.email === email;
    el.textContent = "";
    if (mine && typeof c.photo === "string" && /^(data:image\/(jpeg|png|webp);base64,|blob:)/.test(c.photo)) { el.appendChild(img(c.photo)); el.style.background = "#222"; return; }
    if (mine && typeof c.sym === "string" && /^kid\d{2}$/.test(c.sym)) { el.appendChild(img(base + "assets/img/" + c.sym + ".png")); el.style.background = grad(c.color); return; }
    if (mine && c.sym) {
      var sp = document.createElement("span"); sp.style.cssText = "font-size:.55em;line-height:1;display:inline-flex";
      sp.innerHTML = symSvg(c.sym, c.emoji);
      el.appendChild(sp); el.style.background = grad(c.color); return;
    }
    el.textContent = letter; el.style.background = "linear-gradient(135deg,#E50914,#7A0008)";
  }
  function grad(i) { i = parseInt(i, 10) || 0; var p = PAL[(((i || 0) % PAL.length) + PAL.length) % PAL.length]; return "linear-gradient(135deg," + p[0] + "," + p[1] + ")"; }
  // hoofdprofiel ophalen en bewaren (alleen met een geldige sessie)
  function refresh(s, done) {
    if (!s || !s.access_token || (s.expires_at && s.expires_at * 1000 < Date.now())) return;
    var h = { apikey: CFG.anonKey, Authorization: "Bearer " + s.access_token };
    // build 146: profielen via device-auth get_profiles (versleuteld op de server); kent de functie die actie niet
    // (400 unknown_action, alleen bij een terugrol), dan de oude route via account_data
    fetch(CFG.url + "/functions/v1/device-auth", { method: "POST", headers: { apikey: CFG.anonKey, Authorization: h.Authorization, "Content-Type": "application/json" }, body: JSON.stringify({ action: "get_profiles" }) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.ok && j && Array.isArray(j.profiles)) return j.profiles;
          if (r.status === 400 && j && j.error === "unknown_action") {
            return fetch(CFG.url + "/rest/v1/account_data?select=profiles", { headers: h }).then(function (x) { return x.json(); })
              .then(function (rows) { return (rows && rows[0] && rows[0].profiles) || []; });
          }
          throw new Error("profiles");
        });
      }).then(function (all) {
      var list = (all || []).filter(function (p) { return p && !p.deleted; });
      var main = list.filter(function (p) { return p.isMain; })[0] || list[0];
      if (!main) return;
      var av = main.avatar || {}, rec = { email: s.user.email, sym: av.symbol || "tv", color: av.colorIndex || 0, emoji: av.emoji && !/^[a-z.]+$/.test(av.emoji) ? av.emoji : null };
      if (main.photo && main.photo.path) {
        var key = main.photo.path + "@" + (main.photo.updated || "");
        var old = null; try { old = JSON.parse(ls("bingr.mainAvatar") || "null"); } catch (e) {}
        if (old && old.key === key && old.photo) { rec.photo = old.photo; rec.key = key; ls("bingr.mainAvatar", JSON.stringify(rec)); done && done(); return; }
        return fetch(CFG.url + "/storage/v1/object/authenticated/avatars/" + main.photo.path, { headers: h }).then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) {
          if (!b) { ls("bingr.mainAvatar", JSON.stringify(rec)); done && done(); return; }
          var img = new Image(); img.onload = function () {
            var cv = document.createElement("canvas"); cv.width = cv.height = 96; var x = cv.getContext("2d"), m = Math.min(img.width, img.height);
            x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 96, 96);
            rec.photo = cv.toDataURL("image/jpeg", 0.85); rec.key = key; ls("bingr.mainAvatar", JSON.stringify(rec)); done && done();
          }; img.src = URL.createObjectURL(b);
        });
      }
      ls("bingr.mainAvatar", JSON.stringify(rec)); done && done();
    }).catch(function () {});
  }
  window.BingrAvatar = { paint: paint, refresh: refresh, session: session, clear: function () { ls("bingr.mainAvatar", null); } };

  var s = session(), email = s && s.user && s.user.email;
  var nl = (ls("bingr.lang") || navigator.language || "nl").toLowerCase().indexOf("nl") === 0;
  var a = document.createElement("a");
  a.href = base + "account/"; a.className = "userbtn"; a.title = nl ? "Mijn Bingr" : "My Bingr"; a.setAttribute("aria-label", a.title);
  var st = document.createElement("style");
  st.textContent = ".userbtn{display:inline-grid;place-items:center;width:38px;height:38px;border-radius:50%;background:#ffffff1f;color:#fff;text-decoration:none;flex:none;transition:background .2s,transform .2s;overflow:hidden}" +
    ".userbtn:hover{transform:scale(1.06)}.userbtn .ini{display:grid;place-items:center;width:100%;height:100%;border-radius:50%;font-weight:800;font-size:16px}";
  document.head.appendChild(st);
  if (email) {
    var ini = document.createElement("span"); ini.className = "ini"; a.appendChild(ini); paint(ini, email);
    refresh(s, function () { paint(ini, email); });
  } else {
    a.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2c-4.4 0-8 2.3-8 5.2V21h16v-1.8c0-2.9-3.6-5.2-8-5.2Z"/></svg>';
  }
  var slot = document.querySelector("[data-userbtn]");
  if (slot) slot.appendChild(a);
})();
