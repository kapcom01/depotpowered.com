# Depotpowered

A static catalog of Steam games that were manually tested to launch **without
the Steam client running**. Only games with status `works` in `known_games`
are listed. Plain HTML/CSS/JS: no framework, no build step.

## Files

| Path | Purpose |
|---|---|
| `known_games` | Source list: `<appid> <platform> <status> <buildid>` |
| `index.html`, `js/home.js` | Store page: featured carousel, search, filters, sorting |
| `game.html`, `js/game.js` | Game page: `game.html?appid=<id>` |
| `js/data.js` | Loads `known_games`, metadata and image URLs (shared) |
| `css/style.css` | All styles (desktop, Steam Deck 1280×800, mobile) |
| `data/games.json` | Optional metadata snapshot (see below) |
| `scripts/fetch_metadata.py` | Rebuilds `data/games.json` |

## Where the data comes from (at runtime, in the browser)

- **Images**: Steam's public CDN, `shared.akamai.steamstatic.com/store_item_assets/steam/apps/<id>/…`
  (header, library capsule, hero, logo) and `…/community_assets/images/apps/<id>/<hash>.jpg` (icon).
  Plain `<img>` tags, no key. Each image falls back to the next candidate and finally to a text placeholder.
- **Metadata** (name, developer, release date, genres, tags, Steam Deck rating, review %):
  [api.steamcmd.net](https://www.steamcmd.net/) `/v1/info/<appid>`, which allows cross-origin
  requests and needs no key. Live results are cached in `localStorage` for 7 days.

`data/games.json` is a trimmed snapshot of the same steamcmd.net data plus the
tag-name list (Steam's tag API cannot be called from a browser). When present
it is used first, so the page loads instantly and still works if steamcmd.net is
down. Without it the site fetches everything live (tags are then not shown).

Apps that steamcmd.net reports as empty (hidden/unlisted apps) are not listed.

## Updating

1. Edit `known_games`.
2. Optionally refresh the snapshot: `python3 scripts/fetch_metadata.py`
   (if you skip this, new games are fetched live by visitors' browsers).

After editing anything in `js/`, `css/` or `img/`, the asset versions must be
re-stamped with `python3 scripts/stamp_versions.py`. A pre-commit hook does this
automatically; enable it once per clone with
`git config core.hooksPath .githooks`. It adds a content hash
to each asset link (`js/game.js?v=3fa9c1d2`), so visitors' browsers fetch the
new files instead of mixing cached old ones with new ones.

## Run locally

```sh
python3 scripts/serve.py        # no-cache dev server
# open http://localhost:8000
```

(`fetch()` does not work from `file://`, so a local server is needed.)

## Deploy on GitHub Pages

Push the repository, then in **Settings → Pages** choose "Deploy from a branch",
branch `main`, folder `/ (root)`. All paths are relative, so it works both at
`<user>.github.io/<repo>/` and on a custom domain. `.nojekyll` disables Jekyll processing.

## Disclaimer

Independent fan project, not affiliated with Valve Corporation. Steam is a
trademark of Valve Corporation; game names and artwork belong to their owners.
