#!/usr/bin/env python3
"""Haalt echte TMDB-posters op voor de screenshots in "Zo ziet Bingr eruit" (voorbereiding, nog niet gekoppeld aan de generator).

Bron: de openbare functie `splash-covers` van Bingr (zelfde route als de apps): geen TMDB-sleutel nodig, niets geheims.
  python3 tools/fetch_tmdb_covers.py [--out /tmp/tmdb-covers] [--w w342]
Schrijft <out>/movies/<id>.jpg, <out>/tv/<id>.jpg en <out>/index.json (id, titel). Nodig: toegang tot
vjewsncmsxmhmhnoxwqx.supabase.co en image.tmdb.org (in de sandbox nu geblokkeerd: 403 van de proxy).
Volgende stap (zodra dit draait): in AppStore/generator (iptv-ios-appletv) posterURL() laten teruggeven wat in <out> staat,
de screenshots opnieuw renderen (NL en EN), comprimeren naar assets/img/{nl,en}/*.webp/jpg en de TMDB-vermelding in de
footer zetten. De huidige covers van de site zijn bewust verzonnen (zie make_covers.mjs); dit wijzigt dat alleen voor de
screenshots, op verzoek van Léon (04-12-2026).
"""
import argparse, json, os, sys, urllib.request

URL = "https://vjewsncmsxmhmhnoxwqx.supabase.co/functions/v1/splash-covers"
KEY = "sb_publishable_lpIup6Omq5kW2k3oICGZ4g_HPGac5A3"  # publieke publishable key (mag in de repo)

def get(url, headers=None):
    req = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="/tmp/tmdb-covers")
    ap.add_argument("--w", default="w342")
    a = ap.parse_args()
    data = json.loads(get(URL, {"apikey": KEY, "Authorization": "Bearer " + KEY}))
    index = []
    for kind in ("movies", "tv"):
        os.makedirs(os.path.join(a.out, kind), exist_ok=True)
        for it in data.get(kind, []):
            poster = (it.get("poster") or "").replace("/w500/", "/" + a.w + "/")
            if not poster.startswith("https://image.tmdb.org/"):
                continue
            path = os.path.join(a.out, kind, f"{it['id']}.jpg")
            with open(path, "wb") as f:
                f.write(get(poster))
            index.append({"kind": kind, "id": it["id"], "title": it.get("title")})
    with open(os.path.join(a.out, "index.json"), "w") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
    print(len(index), "posters in", a.out)

if __name__ == "__main__":
    sys.exit(main())
