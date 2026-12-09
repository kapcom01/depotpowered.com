/* Game detail page: game.html?appid=123 */
async function renderGame() {
  const { h, img, fmtDate } = Depot;
  const main = document.getElementById("game");
  const appid = new URLSearchParams(location.search).get("appid") || "";
  const crumbs = (name) => h("p", { class: "crumbs" }, h("a", { href: "./" }, "All games"), name ? " › " + name : "");

  let g;
  try {
    g = /^\d+$/.test(appid) ? await Depot.loadOne(appid) : null;
  } catch (err) {
    main.replaceChildren(crumbs(), h("div", { class: "empty" }, "Could not load the game list: " + err.message));
    return;
  }
  if (!g) {
    main.replaceChildren(crumbs(), h("div", { class: "empty" }, "This game is not in the depot."));
    return;
  }

  document.title = g.name + " — Depotpowered";
  // Background art: only set it once the image is known to exist.
  const bgProbe = new Image();
  bgProbe.onload = () => { document.getElementById("bg").style.backgroundImage = `url("${bgProbe.src}")`; };
  bgProbe.src = g.images.hero[0];

  const fact = (label, value) => value ? h("tr", {}, h("th", {}, label), h("td", {}, value)) : null;
  const names = (list) => list.length ? list.join(", ") : null;

  // Hero art with the game logo on top; poster fallback if there is no hero.
  const media = h("div", { class: "game-media" }, img(g.images.hero, g.name));
  if (g.images.logo.length) media.append(img(g.images.logo, "", "logo"));

  main.replaceChildren(
    crumbs(g.name),
    h("h1", { class: "game-title" },
      g.images.icon && img([g.images.icon], "", "icon"),
      g.name),
    h("div", { class: "game-top" },
      media,
      h("div", { class: "game-side" },
        img([g.images.header], g.name, "header"),
        h("table", { class: "facts" }, h("tbody", {},
          fact("Reviews", Depot.reviewEl(g.review) && h("span", {}, Depot.reviewEl(g.review), ` (${g.review}%)`)),
          fact("Released", g.released && fmtDate(g.released)),
          fact("Developer", names(g.developers)),
          fact("Publisher", names(g.publishers)),
          fact("Steam Deck", g.known && Depot.deckEl(g.deck)),
          fact("App ID", g.appid))),
        g.tags.length > 0 && h("div", { class: "chips", style: "margin-top:10px" },
          g.tags.slice(0, 12).map((t) => h("span", { class: "chip" }, t))),
      ),
    ),
    h("div", { class: "game-body" },
      h("div", {},
        h("div", { class: "panel tested" },
          h("h2", {}, "Tested without the client"),
          h("p", {}, "This game was manually tested and launches ",
            h("strong", {}, "without the Steam client running"),
            ". Once installed, it does not depend on Steam's DRM."),
          h("p", { class: "muted" }, "Results can change with future game updates."),
        ),
        g.genres.length > 0 && h("div", { class: "panel", style: "margin-top:16px" },
          h("h2", {}, "Genres"),
          h("div", { class: "chips" }, g.genres.map((t) => h("span", { class: "chip" }, t)))),
        !g.known && h("div", { class: "notice" }, "Details for this game could not be loaded right now."),
      ),
      h("div", { class: "panel actions" },
        h("h2", {}, "Links"),
        h("a", { class: "btn", href: g.links.steamdb, rel: "noopener" }, "View on SteamDB"),
        h("a", { class: "btn btn-dark", href: g.links.store, rel: "noopener" }, "Store page"),
      ),
    ),
  );
}

// Never leave the page stuck on "Loading…": show what went wrong instead.
renderGame().catch((err) => {
  console.error(err);
  document.getElementById("game").replaceChildren(Depot.h("div", { class: "empty" },
    "Something went wrong while showing this game. Try reloading the page. (" + err.message + ")"));
});
