/* Home page: featured carousel + searchable, filterable list. */
(() => {
  const { h, img, fmtDate } = Depot;
  const $ = (id) => document.getElementById(id);

  let games = [];
  const selected = { deck: new Set(), genre: new Set(), type: new Set() };
  const GROUPS = [
    { key: "deck", title: "Steam Deck", values: (g) => [g.deck] },
    { key: "type", title: "Type", values: (g) => [g.type], label: (v) => v[0].toUpperCase() + v.slice(1) },
    { key: "genre", title: "Genre", values: (g) => g.genres },
  ];
  const DECK_ORDER = ["Verified", "Playable", "Unsupported", "Unknown"];

  const gameUrl = (g) => "game.html?appid=" + encodeURIComponent(g.appid);

  /* ---------- list ---------- */

  function matches(g) {
    const q = $("q").value.trim().toLowerCase();
    if (q) {
      const hay = [g.name, g.appid, ...g.genres, ...g.tags, ...g.developers, ...g.publishers].join(" ").toLowerCase();
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return GROUPS.every(({ key, values }) =>
      !selected[key].size || values(g).some((v) => selected[key].has(v)));
  }

  const SORTS = {
    name: (a, b) => a.name.localeCompare(b.name),
    released: (a, b) => (b.released || 0) - (a.released || 0),
    review: (a, b) => (b.review ?? -1) - (a.review ?? -1),
  };

  function row(g) {
    return h("a", { class: "row" + (g.known ? "" : " loading"), href: gameUrl(g) },
      h("div", { class: "thumb" }, img([g.images.header, g.images.capsule[0]], g.name)),
      h("div", {},
        h("div", { class: "name" }, g.name),
        h("div", { class: "meta" },
          g.type === "demo" && h("span", { class: "badge badge-demo" }, "Demo"),
          g.genres.length > 0 && h("span", {}, g.genres.slice(0, 3).join(", "))),
      ),
      h("div", { class: "side" },
        h("span", {}, g.released ? fmtDate(g.released) : ""),
        Depot.reviewEl(g.review),
        g.known && Depot.deckEl(g.deck)),
    );
  }

  function renderList() {
    const shown = games.filter(matches).sort(SORTS[$("sort").value]);
    $("count").textContent = shown.length === games.length
      ? `${games.length} games`
      : `${shown.length} of ${games.length} games`;
    $("list").replaceChildren(...(shown.length
      ? shown.map(row)
      : [h("div", { class: "empty" }, "No games match your search or filters.")]));
  }

  /* ---------- filters ---------- */

  function renderFilters() {
    const groups = GROUPS.map(({ key, title, values, label }) => {
      const counts = new Map();
      for (const g of games) for (const v of values(g)) counts.set(v, (counts.get(v) || 0) + 1);
      let keys = [...counts.keys()];
      keys = key === "deck"
        ? DECK_ORDER.filter((k) => counts.has(k))
        : key === "genre" ? keys.sort((a, b) => counts.get(b) - counts.get(a)) : keys.sort();
      if (keys.length < 2 && !selected[key].size) return null;   // nothing to choose
      return h("div", { class: "filter-group" },
        h("h4", {}, title),
        keys.map((v) => h("label", {},
          h("input", {
            type: "checkbox", checked: selected[key].has(v),
            onchange: (e) => { e.target.checked ? selected[key].add(v) : selected[key].delete(v); renderList(); },
          }),
          label ? label(v) : v,
          h("span", { class: "count" }, counts.get(v)))));
    });
    $("filter-groups").replaceChildren(...groups.filter(Boolean));
  }

  $("reset").addEventListener("click", () => {
    Object.values(selected).forEach((s) => s.clear());
    $("q").value = "";
    renderFilters();
    renderList();
  });
  $("q").addEventListener("input", renderList);
  $("sort").addEventListener("change", renderList);
  // Filters start collapsed on small screens.
  if (matchMedia("(max-width: 760px)").matches) $("filters").open = false;

  /* ---------- featured carousel ---------- */

  let slideIndex = 0, timer = null, featuredBuilt = false;

  // Pick the same featured set all day, a different one tomorrow.
  function pickFeatured() {
    let seed = Math.floor(Date.now() / 86400000);
    const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const pool = games.filter((g) => g.known && g.type === "game");
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 8);
  }

  function buildFeatured() {
    const picks = pickFeatured();
    if (picks.length < 3) return;
    featuredBuilt = true;
    $("featured-section").hidden = false;
    $("slides").replaceChildren(...picks.map((g, i) =>
      h("a", { class: "slide" + (i ? "" : " active"), href: gameUrl(g) },
        h("div", { class: "slide-art" }, img([g.images.header], g.name)),
        h("div", { class: "slide-info" },
          h("h3", {}, g.name),
          h("div", { class: "muted" }, g.released ? "Released " + fmtDate(g.released) : ""),
          Depot.reviewEl(g.review),
          h("div", {}, Depot.deckEl(g.deck)),
          h("div", { class: "chips" }, (g.tags.length ? g.tags : g.genres).slice(0, 5)
            .map((t) => h("span", { class: "chip" }, t)))))));
    $("dots").replaceChildren(...picks.map((_, i) =>
      h("button", { "aria-label": "Show item " + (i + 1), class: i ? "" : "active", onclick: () => show(i) })));
    autoplay();
  }

  function show(i) {
    const slides = $("slides").children, dots = $("dots").children;
    slideIndex = (i + slides.length) % slides.length;
    [...slides].forEach((s, n) => s.classList.toggle("active", n === slideIndex));
    [...dots].forEach((d, n) => d.classList.toggle("active", n === slideIndex));
    autoplay();
  }
  function autoplay() {
    clearInterval(timer);
    timer = setInterval(() => show(slideIndex + 1), 7000);
  }
  $("prev").addEventListener("click", () => show(slideIndex - 1));
  $("next").addEventListener("click", () => show(slideIndex + 1));
  $("carousel").addEventListener("mouseenter", () => clearInterval(timer));
  $("carousel").addEventListener("mouseleave", autoplay);
  // Swipe on touch screens.
  let touchX = null;
  $("carousel").addEventListener("touchstart", (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  $("carousel").addEventListener("touchend", (e) => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    if (Math.abs(dx) > 40) show(slideIndex + (dx < 0 ? 1 : -1));
    touchX = null;
  });

  /* ---------- go ---------- */

  Depot.loadAll((list) => {
    games = list;
    const loading = games.filter((g) => !g.known).length;
    $("status").textContent = loading ? `Loading details for ${loading} games…` : "";
    $("tagline").textContent = `${games.length} games tested to launch without the Steam client`;
    if (!featuredBuilt && !loading) buildFeatured();
    renderFilters();
    renderList();
  }).then(() => {
    // Anything still unknown after loading finished could not be fetched.
    const failed = games.filter((g) => !g.known).length;
    $("status").textContent = failed ? `Details unavailable for ${failed} games` : "";
    if (!featuredBuilt) buildFeatured();
  }).catch((err) => {
    $("status").textContent = "";
    $("list").replaceChildren(h("div", { class: "empty" }, "Could not load the game list: " + err.message));
  });
})();
