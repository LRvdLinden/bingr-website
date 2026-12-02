"""Maakt per changelog-versie een eigen statische pagina: changelog/<versie>/index.html (en de OG-afbeeldingen).

Bron: assets/changelog.json (door tools/sync_website.py uit iptv-ios-appletv gekopieerd). Elke versie krijgt een eigen URL
(https://bingr.online/changelog/1.1.6/) met eigen <title>, description, hreflang, Open Graph/Twitter-tags, JSON-LD
(BreadcrumbList + TechArticle) en de punten als echte HTML (NL en EN in data-l-blokken, zoals support en privacy).
Nav, footer en scriptversies komen uit changelog/index.html, zodat ze gelijk blijven met de rest van de site.

OG-afbeeldingen (1200x630 jpg, assets/og/changelog/<versie>.jpg en assets/og/en/changelog/<versie>.jpg): met --og worden
ontbrekende afbeeldingen (en die van de nieuwste versie) gerenderd met Playwright/Chromium (--og-all: alles opnieuw). Zonder --og alleen een waarschuwing.

Gebruik:  python3 tools/make_changelog_pages.py [--og | --og-all] [--check]
"""
import html, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BASE = "https://bingr.online/"
CHROMIUM = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"

MONTHS = {"nl": ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"],
          "en": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]}
PLAT = {"ios": "iOS", "ipados": "iPadOS", "tvos": "tvOS", "macos": "macOS", "android": "Android", "androidtv": "Android TV",
        "windows": "Windows", "web": "Website", "server": "Server"}
PCLASS = {"android": "and", "androidtv": "and", "windows": "win", "web": "web", "server": "srv"}
APPS = ["ios", "ipados", "tvos", "macos", "android", "androidtv", "windows"]
WINDOWS_FROM = 140
DROPPED = ("tizen", "webos")
TYPES = ["new", "improved", "fixed"]
TL = {"nl": {"new": "Nieuw", "improved": "Verbeterd", "fixed": "Opgelost"}, "en": {"new": "New", "improved": "Improved", "fixed": "Fixed"}}


def e(s):
    return html.escape(str(s), quote=True)


def date_txt(d, lang):
    y, m, dd = d.split("-")
    return f"{int(dd)} {MONTHS[lang][int(m) - 1]} {y}" if lang == "nl" else f"{int(dd)} {MONTHS['en'][int(m) - 1]} {y}"


def load():
    data = json.loads((ROOT / "assets/changelog.json").read_text(encoding="utf-8"))
    out = []
    for i, x in enumerate(data):
        items = x.get("items")
        if items is None:  # oud formaat
            items = [{"type": "new", "platforms": x.get("platforms") or [], "nl": nl, "en": (x.get("en") or [])[j] if j < len(x.get("en") or []) else nl}
                     for j, nl in enumerate(x.get("nl") or [])]
        hi = x["build"]
        lo = data[i + 1]["build"] + 1 if i + 1 < len(data) else hi
        out.append({"version": x["version"], "date": x["date"], "hi": hi, "lo": lo, "items": items, "builds": x.get("builds") or {}})
    return out


def eff(pl):
    return [p for p in pl if p not in DROPPED]


def build_range(v):
    return str(v["hi"]) if v["lo"] >= v["hi"] else f"{v['lo']}–{v['hi']}"


def builds_line(v, lang):
    """Optioneel veld builds {platform: build}: een apparaat heeft zijn eigen build; gelijke builds samengevoegd."""
    by = {}
    for k in PLAT:
        b = v["builds"].get(k)
        if isinstance(b, int):
            by.setdefault(b, []).append(PLAT[k] if k != "web" else ("Website" if lang == "nl" else "Website"))
    if not by:
        return ""
    return " · ".join(f"Build {b}: {', '.join(n)}" for b, n in sorted(by.items()))


def counts(v):
    return {t: sum(1 for i in v["items"] if i.get("type") == t) for t in TYPES}


def plat_chips(pl, build, lang):
    pl = eff(pl)
    apps = [p for p in APPS if not (p == "windows" and build < WINDOWS_FROM)]
    out, rest = [], pl
    if apps and all(p in pl for p in apps):
        out.append(f'<span class="pi all">{"Alle apps" if lang == "nl" else "All apps"}</span>')
        rest = [p for p in pl if p not in apps]
    for k in PLAT:
        if k in rest:
            out.append(f'<span class="pi {PCLASS.get(k, "")}">{PLAT[k]}</span>')
    return f'<span class="pl">{"".join(out)}</span>' if out else ""


def platforms_used(v):
    s = []
    for i in v["items"]:
        for p in eff(i.get("platforms") or []):
            if p not in s:
                s.append(p)
    return [p for p in PLAT if p in s]


def plat_phrase(v, lang):
    used = platforms_used(v)
    apps = [p for p in APPS if not (p == "windows" and v["hi"] < WINDOWS_FROM)]
    if apps and all(p in used for p in apps):
        extra = [PLAT[p] for p in used if p not in apps]
        base = "alle apps" if lang == "nl" else "all apps"
        return base + ("" if not extra else (" en " if lang == "nl" else " and ") + ", ".join(extra).replace("Website", "web").replace("Server", "server"))
    names = [PLAT[p].replace("Website", "web").replace("Server", "server") for p in used]
    if len(names) > 1:
        return ", ".join(names[:-1]) + (" en " if lang == "nl" else " and ") + names[-1]
    return names[0] if names else ""


def cut(text, n):
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= n:
        return text
    t = text[:n].rsplit(" ", 1)[0].rstrip(",;:-(")
    return t + "…"


def seo(v, lang):
    c = counts(v)
    n = sum(c.values())
    ver = v["version"]
    if lang == "nl":
        title = f"Bingr {ver}: wat is er nieuw | Changelog"
        parts = [f"{c[t]} {TL['nl'][t].lower()}" for t in TYPES if c[t]]
        head = f"Bingr {ver} van {date_txt(v['date'], 'nl')}: {n} {'wijziging' if n == 1 else 'wijzigingen'} ({', '.join(parts)}) voor {plat_phrase(v, 'nl')}. "
    else:
        title = f"Bingr {ver}: what's new | Changelog"
        parts = [f"{c[t]} {TL['en'][t].lower()}" for t in TYPES if c[t]]
        head = f"Bingr {ver} from {date_txt(v['date'], 'en')}: {n} {'change' if n == 1 else 'changes'} ({', '.join(parts)}) for {plat_phrase(v, 'en')}. "
    first = (v["items"][0].get(lang) or v["items"][0].get("nl") or "") if v["items"] else ""
    first = re.sub(r"^(Nieuw|Verbeterd|Opgelost|New|Improved|Fixed):\s*", "", first)
    room = 158 - len(head)
    desc = head.rstrip() if room < 30 else head + cut(first, room)
    if len(desc) > 160:
        desc = cut(desc, 159)
    return title, desc


def og_alt(v, lang):
    return (f"Bingr versie {v['version']}: wat is er nieuw" if lang == "nl"
            else f"Bingr version {v['version']}: what's new")


def bi(nl, en, tag="span", cls=""):
    c = f' class="{cls}"' if cls else ""
    return f'<{tag} data-l="nl"{c}>{nl}</{tag}><{tag} data-l="en"{c} hidden>{en}</{tag}>'


def shared():
    """nav + footer en scriptversies uit changelog/index.html, met paden van changelog/<versie>/."""
    t = (ROOT / "changelog/index.html").read_text(encoding="utf-8")
    nav = t[t.index('<nav id="nav"'):t.index("</nav>") + len("</nav>")]
    foot = t[t.index("<footer>"):t.index("</footer>") + len("</footer>")]
    chunk = nav + "\n@@MAIN@@\n" + foot
    chunk = chunk.replace('href="../', 'href="../../').replace(' aria-current="page"', "")
    ver = {k: re.search(k + r"\.(?:js|css)\?v=(\d+)", t).group(1) for k in ("site", "userbtn")}
    css = re.search(r"site\.css\?v=(\d+)", t).group(1)
    return chunk, ver, css


def page(v, prev, nxt, chunk, ver, css):
    version = v["version"]
    url = f"{BASE}changelog/{version}/"
    url_en = url + "?lang=en"
    t_nl, d_nl = seo(v, "nl")
    t_en, d_en = seo(v, "en")
    og_nl = f"{BASE}assets/og/changelog/{version}.jpg"
    og_en = f"{BASE}assets/og/en/changelog/{version}.jpg"
    n = sum(counts(v).values())

    def groups(lang):
        out = []
        for t in TYPES:
            rows = [i for i in v["items"] if i.get("type") == t]
            if not rows:
                continue
            lis = "".join(f"<li>{e(i.get(lang) or i.get('nl'))}{plat_chips(i.get('platforms') or [], v['hi'], lang)}</li>" for i in rows)
            out.append(f'<div class="grp {t}"><h2>{TL[lang][t]}</h2><ul>{lis}</ul></div>')
        return "".join(out)

    c = counts(v)
    chips = lambda lang: "".join(f'<span class="tc {t}">{TL[lang][t]} <span class="n">{c[t]}</span></span>' for t in TYPES if c[t])
    nav_links = []
    if nxt:
        nav_links.append(f'<a href="../{nxt["version"]}/" rel="next">{bi("← Nieuwer: " + nxt["version"], "← Newer: " + nxt["version"])}</a>')
    if prev:
        nav_links.append(f'<a href="../{prev["version"]}/" rel="prev">{bi("Ouder: " + prev["version"] + " →", "Older: " + prev["version"] + " →")}</a>')
    crumbs = ('<div class="crumbs" role="navigation" aria-label="Kruimelpad"><a href="../../">Bingr</a><span aria-hidden="true">›</span>'
              f'<a href="../">Changelog</a><span aria-hidden="true">›</span><span aria-current="page">{e(version)}</span></div>')
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Bingr", "item": BASE},
            {"@type": "ListItem", "position": 2, "name": "Changelog", "item": BASE + "changelog/"},
            {"@type": "ListItem", "position": 3, "name": f"Bingr {version}", "item": url}]},
        {"@type": "TechArticle", "@id": url + "#article", "headline": f"Bingr {version}: wat is er nieuw", "description": d_nl,
         "inLanguage": "nl", "url": url, "mainEntityOfPage": url, "datePublished": v["date"], "dateModified": v["date"], "image": og_nl,
         "author": {"@id": BASE + "#organization"}, "publisher": {"@id": BASE + "#organization"},
         "about": {"@type": "SoftwareApplication", "name": "Bingr", "softwareVersion": version,
                   "operatingSystem": ", ".join(PLAT[p] for p in platforms_used(v) if p not in ("web", "server")) or "iOS"}},
    ]}
    ld_json = json.dumps(ld, ensure_ascii=False, indent=1).replace("</", "<\\/")
    ver_slug = e(version)
    chunk_nav, chunk_foot = chunk.split("\n@@MAIN@@\n")
    return f"""<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- Gemaakt door tools/make_changelog_pages.py uit assets/changelog.json; niet met de hand wijzigen. -->
<title data-en="{e(t_en)}">{e(t_nl)}</title>
<meta name="description" content="{e(d_nl)}" data-en="{e(d_en)}">
<!-- NL/EN: ?lang=nl en ?lang=en zijn de taalversies, zonder ?lang= de browsertaal; canonical via assets/js/site.js -->
<link rel="alternate" hreflang="nl" href="{url}">
<link rel="alternate" hreflang="en" href="{url_en}">
<link rel="alternate" hreflang="x-default" href="{url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Bingr">
<meta property="og:locale" content="nl_NL">
<meta property="og:locale:alternate" content="en_GB">
<meta property="og:title" content="{e(t_nl)}" data-en="{e(t_en)}">
<meta property="og:description" content="{e(d_nl)}" data-en="{e(d_en)}">
<meta property="og:url" content="{url}">
<meta property="article:published_time" content="{v['date']}">
<meta property="og:image" content="{og_nl}" data-en="{og_en}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:alt" content="{e(og_alt(v, 'nl'))}" data-en="{e(og_alt(v, 'en'))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(t_nl)}" data-en="{e(t_en)}">
<meta name="twitter:description" content="{e(d_nl)}" data-en="{e(d_en)}">
<meta name="twitter:image" content="{og_nl}" data-en="{og_en}">
<meta name="twitter:image:alt" content="{e(og_alt(v, 'nl'))}" data-en="{e(og_alt(v, 'en'))}">
<meta name="theme-color" content="#000000">
<link rel="icon" href="../../favicon.png">
<link rel="apple-touch-icon" href="../../apple-touch-icon.png">
<link rel="stylesheet" href="../../assets/css/site.css?v={css}">
<link rel="stylesheet" href="../../assets/css/changelog-version.css?v=1">
<script src="../../assets/js/consent.js" data-base="../../"></script>
<script type="application/ld+json">
{ld_json}
</script>
</head>
<body class="sub-page">
{chunk_nav}
<main><div class="wrap narrow">
  <header class="phead"><h1 class="ttl">Bingr {ver_slug}</h1>
  {crumbs}
    <p class="sub">{bi(f"{date_txt(v['date'], 'nl')} · {n} {'wijziging' if n == 1 else 'wijzigingen'}", f"{date_txt(v['date'], 'en')} · {n} {'change' if n == 1 else 'changes'}")}</p>
    <p class="tcs">{bi(chips('nl'), chips('en'))}</p></header>
  <article class="vbody">{bi(groups('nl'), groups('en'), 'div')}</article>
  <p class="vnav">{" ".join(nav_links)}<a href="../" class="all">{bi("Alle versies", "All versions")}</a></p>
</div></main>
{chunk_foot}
<script src="../../assets/js/site.js?v={ver['site']}" data-base="../../"></script>
<script src="../../assets/js/userbtn.js?v={ver['userbtn']}" data-base="../../"></script>
</body>
</html>
"""


OG_HTML = """<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1200px;height:630px;overflow:hidden;background:#000}
body{font-family:Inter,"Inter Display",Arial,sans-serif;color:#fff;position:relative;
 background:radial-gradient(ellipse 900px 520px at 100% 100%,#5a0309 0%,#2a0206 45%,transparent 75%),radial-gradient(ellipse 700px 420px at 0% 0%,#2a0206 0%,transparent 70%),#000}
.logo{position:absolute;left:80px;top:72px;font-weight:900;font-size:64px;letter-spacing:.02em;line-height:1;padding-bottom:10px}
.logo::after{content:"";position:absolute;left:4%;right:4%;bottom:0;height:7px;border-radius:7px;background:#E50914}
.url{position:absolute;right:80px;top:84px;font-size:26px;color:#9a9a9a;font-weight:500}
.kick{position:absolute;left:82px;top:190px;font-size:34px;font-weight:600;color:#c4c4c4}
.title{position:absolute;left:78px;top:222px;font-size:130px;font-weight:900;letter-spacing:-.04em;line-height:1}
.sub{position:absolute;left:82px;top:362px;font-size:38px;font-weight:500;color:#c4c4c4}
.plats{position:absolute;left:82px;right:80px;top:424px;display:flex;flex-wrap:wrap;gap:10px}
.plat{display:inline-flex;align-items:center;gap:8px;font-size:20px;font-weight:600;color:#d8d8d8;background:#ffffff14;border-radius:9px;padding:5px 12px 5px 10px}
.plat svg{width:23px;height:23px}
.chips{position:absolute;left:82px;top:538px;display:flex;gap:14px}
.chip{font-size:26px;font-weight:600;border-radius:30px;padding:9px 22px;background:#161616;border:1px solid #ffffff1f}
.chip b{opacity:.8;margin-left:8px;font-weight:700}
.chip.new{color:#6ee68a;background:#0f1d13}.chip.improved{color:#8fb8ff;background:#0f1522}.chip.fixed{color:#ffc56b;background:#221a0c}
</style></head><body>
<div class="logo">BINGR</div><div class="url">%(url)s</div>
<div class="kick">%(kick)s</div><div class="title">%(ver)s</div><div class="sub">%(sub)s</div>
<div class="plats">%(plats)s</div><div class="chips">%(chips)s</div></body></html>"""


def platform_icons():
    """De pictogrammen van de box "Nieuwste versie per apparaat" (IC in changelog/index.html), zodat de OG's dezelfde tonen."""
    src = (ROOT / "changelog/index.html").read_text(encoding="utf-8")
    block = src[src.index("const IC = {"):src.index("const P = [[")]
    wrap = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">%s</svg>'
    out = {}
    for m in re.finditer(r"^\s{4}(\w+): (?:S\('(.*)'\)|`(.*)`),\s*$", block, re.M):
        out[m.group(1)] = wrap % m.group(2) if m.group(2) is not None else m.group(3)
    return out


def og_files(v):
    return {"nl": ROOT / f"assets/og/changelog/{v['version']}.jpg", "en": ROOT / f"assets/og/en/changelog/{v['version']}.jpg"}


def render_og(versions, force):
    todo = [(v, lang, p) for i, v in enumerate(versions) for lang, p in og_files(v).items() if force or i == 0 or not p.exists()]  # nieuwste versie altijd opnieuw: de aantallen veranderen per build
    if not todo:
        return []
    from playwright.sync_api import sync_playwright
    ic = platform_icons()
    done = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=CHROMIUM if pathlib.Path(CHROMIUM).exists() else None)
        pg = b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        for v, lang, p in todo:
            c = counts(v)
            chips = "".join(f'<span class="chip {t}">{TL[lang][t]}<b>{c[t]}</b></span>' for t in TYPES if c[t])
            plats = "".join(f'<span class="plat">{ic.get(k, "")}{PLAT[k]}</span>' for k in platforms_used(v))
            kick = "Wat is er nieuw in" if lang == "nl" else "What's new in"
            sub = date_txt(v["date"], lang)
            doc = OG_HTML
            for k, val in {"url": f"bingr.online/changelog/{v['version']}", "kick": kick, "ver": e(v["version"]), "sub": e(sub), "chips": chips, "plats": plats}.items():
                doc = doc.replace("%(" + k + ")s", val)
            pg.set_content(doc)
            pg.wait_for_timeout(150)
            p.parent.mkdir(parents=True, exist_ok=True)
            pg.screenshot(path=str(p), type="jpeg", quality=86)
            done.append(p)
        b.close()
    return done


def main():
    versions = load()
    chunk, ver, css = shared()
    for i, v in enumerate(versions):
        nxt = versions[i - 1] if i > 0 else None
        prev = versions[i + 1] if i + 1 < len(versions) else None
        out = ROOT / "changelog" / v["version"] / "index.html"
        text = page(v, prev, nxt, chunk, ver, css)
        if "--check" in sys.argv:
            if not out.exists() or out.read_text(encoding="utf-8") != text:
                raise SystemExit(f"{out.relative_to(ROOT)} is niet bijgewerkt: draai python3 tools/make_changelog_pages.py")
            continue
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
    if "--check" in sys.argv:
        print("changelog-pagina's kloppen")
        return
    if "--og" in sys.argv or "--og-all" in sys.argv:
        done = render_og(versions, "--og-all" in sys.argv)
        print(f"OG-afbeeldingen gemaakt: {len(done)}")
    else:
        missing = [str(p.relative_to(ROOT)) for v in versions for p in og_files(v).values() if not p.exists()]
        if missing:
            print(f"::warning::{len(missing)} OG-afbeeldingen ontbreken (draai met --og)")
    print(f"changelog-pagina's geschreven: {len(versions)}")


if __name__ == "__main__":
    main()
