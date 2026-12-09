#!/usr/bin/env python3
"""Pre-fetch game metadata into data/games.json (optional fallback snapshot).

The website works without this file: it fetches metadata live from
api.steamcmd.net in the visitor's browser. This snapshot makes the first
load faster and keeps names/tags visible if that service is unavailable.
It also provides the tag-name map, since Steam's tag list API cannot be
called from a browser (no CORS).

Usage:  python3 scripts/fetch_metadata.py
Only the Python standard library is needed.
"""
import json
import pathlib
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
KNOWN = ROOT / "known_games"
OUT = ROOT / "data" / "games.json"
INFO_URL = "https://api.steamcmd.net/v1/info/{}"
TAGS_URL = "https://api.steampowered.com/IStoreService/GetTagList/v1/?language=english"
UA = {"User-Agent": "depotpowered-metadata-script"}
# Fields of appinfo "common" that the site reads (see js/data.js normalize()).
KEEP = ("name", "type", "oslist", "associations", "genres", "store_tags",
        "steam_deck_compatibility", "review_percentage", "review_score",
        "steam_release_date", "original_release_date", "header_image",
        "small_capsule", "library_assets_full", "icon")


def get_json(url, tries=3):
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            if attempt == tries - 1:
                print(f"  failed {url}: {e}", file=sys.stderr)
                return None
            time.sleep(2 * (attempt + 1))


def working_appids():
    ids = []
    for line in KNOWN.read_text().splitlines():
        parts = line.split()
        if len(parts) >= 3 and not line.startswith("#") and parts[2] == "works":
            if parts[0] not in ids:
                ids.append(parts[0])
    return ids


def fetch_info(appid):
    d = get_json(INFO_URL.format(appid))
    if not d or d.get("status") != "success":
        return appid, None
    return appid, d["data"].get(appid) or {}


def main():
    ids = working_appids()
    print(f"{len(ids)} working games")

    tags = {}
    t = get_json(TAGS_URL)
    if t:
        tags = {str(x["tagid"]): x["name"] for x in t["response"]["tags"]}
    print(f"{len(tags)} tag names")

    apps = {}
    with ThreadPoolExecutor(max_workers=4) as pool:
        for appid, info in pool.map(fetch_info, ids):
            if info is None:
                # Network failure: leave it out; the browser will fetch it live.
                print(f"  {appid}: fetch failed")
                continue
            if info.get("common"):
                # Same shape as a live steamcmd.net response, trimmed.
                c = info["common"]
                c = {k: c[k] for k in KEEP if k in c}
                deck = c.get("steam_deck_compatibility")
                if deck:
                    c["steam_deck_compatibility"] = {"category": deck.get("category")}
                apps[appid] = {"common": c}
            else:
                # Hidden/unlisted app: record it so the site can skip it.
                apps[appid] = None
            print(f"  {appid}: {'ok' if apps[appid] else 'no data (hidden)'}")

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(
        {"generated": int(time.time()), "tags": tags, "apps": apps},
        separators=(",", ":"), sort_keys=True))
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KiB)")


if __name__ == "__main__":
    main()
