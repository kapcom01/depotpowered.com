/* Depotpowered data layer: known_games + game metadata + image URLs.
 *
 * Metadata sources, in order:
 *   1. data/games.json   snapshot made by scripts/fetch_metadata.py (optional)
 *   2. localStorage      results of earlier live fetches (7 day lifetime)
 *   3. api.steamcmd.net  live, in the visitor's browser (CORS enabled, no key)
 * Images always come straight from Steam's public CDN at runtime.
 */
const Depot = (() => {
  const INFO_URL = "https://api.steamcmd.net/v1/info/";
  const ASSETS = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/";
  const ICONS = "https://shared.akamai.steamstatic.com/community_assets/images/apps/";
  const CACHE_KEY = "depot.meta.v1";
  const CACHE_TTL = 7 * 24 * 3600 * 1000;
  const CONCURRENCY = 4;

  const GENRES = {
    1: "Action", 2: "Strategy", 3: "RPG", 4: "Casual", 9: "Racing", 18: "Sports",
    23: "Indie", 25: "Adventure", 28: "Simulation", 29: "Massively Multiplayer",
    37: "Free to Play", 70: "Early Access", 73: "Violent", 74: "Gore",
  };
  const DECK = { 0: "Unknown", 1: "Unsupported", 2: "Playable", 3: "Verified" };

  let tagNames = {};

  /* ---------- known_games ---------- */

  // Returns [{appid, platforms: ["linux", ...]}] for games tested as working.
  // (platforms is kept in the data but not shown on the site for now.)
  async function loadKnownGames() {
    const res = await fetch("known_games", { cache: "no-cache" });
    if (!res.ok) throw new Error("Could not load known_games");
    const byId = new Map();
    for (const line of (await res.text()).split("\n")) {
      const [appid, platform, status] = line.trim().split(/\s+/);
      if (!appid || appid.startsWith("#") || status !== "works") continue;
      if (!byId.has(appid)) byId.set(appid, { appid, platforms: [] });
      const g = byId.get(appid);
      if (!g.platforms.includes(platform)) g.platforms.push(platform);
    }
    return [...byId.values()];
  }

  /* ---------- metadata ---------- */

  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { return {}; }
  }
  function writeCache(cache) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* full or disabled */ }
  }

  async function loadSnapshot() {
    try {
      const res = await fetch("data/games.json", { cache: "no-cache" });
      if (!res.ok) return {};
      const snap = await res.json();
      tagNames = snap.tags || {};
      return snap.apps || {};
    } catch { return {}; }
  }

  // Raw appinfo ("common" section) -> null when the app is hidden/empty.
  async function fetchLive(appid) {
    const res = await fetch(INFO_URL + appid);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const json = await res.json();
    const app = json.data && json.data[appid];
    return app && app.common ? { common: app.common } : null;
  }

  const pick = (obj) => obj && (obj.english || Object.values(obj)[0]);
  const list = (obj) => (obj ? Object.values(obj) : []);

  // Turn raw appinfo into what the pages use.
  function normalize(game, raw) {
    const c = (raw && raw.common) || {};
    const lib = c.library_assets_full || {};
    const assoc = list(c.associations);
    const ts = Number(c.steam_release_date || c.original_release_date) || 0;
    const file = (asset, fallback) => {
      const f = pick(asset && asset.image) || fallback;
      return ASSETS + game.appid + "/" + f;
    };
    const header = ASSETS + game.appid + "/" + (pick(c.header_image) || "header.jpg");
    return {
      ...game,
      known: !!raw,
      name: c.name || "App " + game.appid,
      type: (c.type || "game").toLowerCase(),
      developers: assoc.filter((a) => a.type === "developer").map((a) => a.name),
      publishers: assoc.filter((a) => a.type === "publisher").map((a) => a.name),
      released: ts ? new Date(ts * 1000) : null,
      genres: list(c.genres).map((id) => GENRES[id]).filter(Boolean),
      tags: list(c.store_tags).map((id) => tagNames[id]).filter(Boolean),
      deck: DECK[(c.steam_deck_compatibility || {}).category || 0],
      review: c.review_percentage ? Number(c.review_percentage) : null,
      images: {
        header,
        // Each list is tried in order until one loads.
        capsule: [ASSETS + game.appid + "/" + (pick(c.small_capsule) || "capsule_231x87.jpg"), header],
        poster: [file(lib.library_capsule, "library_600x900.jpg"), header],
        hero: [file(lib.library_hero, "library_hero.jpg"), header],
        logo: lib.library_logo ? [file(lib.library_logo, "logo.png")] : [],
        icon: c.icon ? ICONS + game.appid + "/" + c.icon + ".jpg" : null,
      },
      links: {
        steamdb: "https://steamdb.info/app/" + game.appid + "/",
        store: "https://store.steampowered.com/app/" + game.appid + "/",
      },
    };
  }

  /* Load metadata for all games. onUpdate(games) is called whenever more
   * data arrives, so the page can render progressively. Hidden apps
   * (confirmed empty by steamcmd.net) are dropped. */
  async function loadAll(onUpdate) {
    const known = await loadKnownGames();
    const snapshot = await loadSnapshot();
    const cache = readCache();
    const now = Date.now();
    const raw = {};
    const missing = [];

    for (const g of known) {
      const cached = cache[g.appid];
      if (g.appid in snapshot) raw[g.appid] = snapshot[g.appid];
      else if (cached && now - cached.at < CACHE_TTL) raw[g.appid] = cached.data;
      else missing.push(g.appid);
    }

    const emit = () => onUpdate(known
      .filter((g) => raw[g.appid] !== null)            // null = hidden app
      .map((g) => normalize(g, raw[g.appid])));        // undefined = not loaded yet
    emit();
    if (!missing.length) return;

    let i = 0, pending = 0;
    const worker = async () => {
      while (i < missing.length) {
        const id = missing[i++];
        try {
          raw[id] = await fetchLive(id);
          cache[id] = { at: Date.now(), data: raw[id] };
        } catch { /* network problem: keep the placeholder */ }
        if (++pending % 8 === 0) emit();
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    writeCache(cache);
    emit();
  }

  /* One game, for the detail page. Uses the snapshot/cache, else fetches live. */
  async function loadOne(appid) {
    const known = (await loadKnownGames()).find((g) => g.appid === appid);
    if (!known) return null;
    const snapshot = await loadSnapshot();
    let raw = snapshot[appid];
    if (raw === undefined) {
      const cached = readCache()[appid];
      raw = cached ? cached.data : undefined;
    }
    if (raw === undefined) {
      try { raw = await fetchLive(appid); } catch { raw = undefined; }
    }
    return normalize(known, raw);
  }

  /* ---------- helpers for pages ---------- */

  // <img> that walks through fallback URLs, then shows a text placeholder.
  function img(urls, alt, className) {
    const el = document.createElement("img");
    const queue = [...urls].filter(Boolean);
    el.alt = alt;
    el.loading = "lazy";
    el.decoding = "async";
    if (className) el.className = className;
    el.onerror = () => {
      if (queue.length) { el.src = queue.shift(); return; }
      const ph = document.createElement("div");
      ph.className = (className || "") + " img-placeholder";
      ph.textContent = alt;
      el.replaceWith(ph);
    };
    el.src = queue.shift() || "";
    return el;
  }

  // Tiny element builder: h("a", {href, class}, child, "text", ...)
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  const fmtDate = (d) => d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Unknown";

  function reviewLabel(p) {
    if (p == null) return null;
    if (p >= 95) return "Overwhelmingly Positive";
    if (p >= 80) return "Very Positive";
    if (p >= 70) return "Mostly Positive";
    if (p >= 40) return "Mixed";
    if (p >= 20) return "Mostly Negative";
    return "Negative";
  }

  function reviewEl(p) {
    if (p == null) return null;
    const cls = p >= 70 ? "review-good" : p >= 40 ? "review-mixed" : "review-bad";
    return h("span", { class: cls, title: p + "% of user reviews are positive" }, reviewLabel(p));
  }

  const deckEl = (deck) => h("span", { class: "deck deck-" + deck }, "Deck: " + deck);

  return { loadAll, loadOne, img, h, fmtDate, reviewLabel, reviewEl, deckEl };
})();
