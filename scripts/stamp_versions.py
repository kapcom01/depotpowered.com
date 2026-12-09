#!/usr/bin/env python3
"""Add a content-hash version to asset links in the HTML pages.

    <script src="js/game.js">  ->  <script src="js/game.js?v=3fa9c1d2">

Browsers (and GitHub Pages, which allows ~10 minutes of caching) treat a
changed ?v= as a new file, so a deploy never mixes old and new scripts.
The hash only changes when the file's contents change.

Run it after editing anything in js/, css/ or img/, before committing:
    python3 scripts/stamp_versions.py
Running it again with no changes does nothing.
"""
import hashlib
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
# src="js/x.js" or href="css/x.css" / "img/x.svg#id", with an optional old ?v=
LINK = re.compile(r'((?:src|href)=")((?:js|css|img)/[^"?#]+)(?:\?v=[0-9a-f]*)?')


def stamp(match):
    path = ROOT / match.group(2)
    if not path.is_file():
        print(f"  warning: {match.group(2)} not found, left as is")
        return match.group(0)
    digest = hashlib.sha256(path.read_bytes()).hexdigest()[:8]
    return f"{match.group(1)}{match.group(2)}?v={digest}"


for page in sorted(ROOT.glob("*.html")):
    old = page.read_text()
    new = LINK.sub(stamp, old)
    if new != old:
        page.write_text(new)
        print(f"updated {page.name}")
    else:
        print(f"{page.name} already up to date")
