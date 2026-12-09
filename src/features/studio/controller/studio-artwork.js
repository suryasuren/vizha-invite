import { skeletonMarkup } from "../../../lib/loading-skeleton.js";
export default function initialize(scope, services) {
  services.VizhaArtworkLibrary = function (api) {
    "use strict";

    const $ = (s) => scope.querySelector(s);
    const esc = (s) =>
      String(s ?? "").replace(
        /[&<>"']/g,
        (c) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[c],
      );
    const collections = [
      ["hindu", "Hindu"],
      ["christian", "Christian"],
      ["islamic", "Islamic"],
      ["wedding", "Wedding"],
      ["engagement", "Engagement"],
      ["reception", "Reception"],
      ["birthday", "Birthday"],
      ["baby-shower", "Baby shower"],
      ["housewarming", "Housewarming"],
      ["naming", "Naming ceremony"],
      ["ear-piercing", "Ear-piercing ceremony"],
      ["manjal-neerattu-vizha", "Manjal Neerattu Vizha"],
    ];
    const categoryOrder = [
      "Couples & people",
      "Plants & trees",
      "Garlands & thoranam",
      "Ritual arrangements",
      "Temples & mandaps",
      "Tassels & bells",
      "Motifs",
      "Lamps & lanterns",
      "Flowers & borders",
      "Arches & pillars",
      "Deity artwork",
      "Birds & feathers",
      "Wedding accessories",
      "Baby & birthday",
      "Birthday decorations",
    ];
    let assets = [],
      favourites = [],
      limit = 30,
      loading = true;
    try {
      const saved = JSON.parse(
        localStorage.getItem("vizha-studio-favourites") || "[]",
      );
      if (Array.isArray(saved))
        favourites = saved.filter((x) => typeof x === "string").slice(0, 500);
    } catch {}
    const host = document.createElement("section");
    host.className = "artwork-browser";
    host.setAttribute("aria-labelledby", "artwork-title");
    host.innerHTML = `<h3 id="artwork-title">Invitation artwork</h3><label class="tool-field">Search artwork<input id="asset-search" type="search" placeholder="Garlands, temples, couples…" autocomplete="off"></label><details class="artwork-filters"><summary>Filter artwork</summary><label class="tool-field">Religion or occasion<select id="asset-collection"><option value="all">All collections</option>${collections.map(([id, label]) => `<option value="${id}">${label}</option>`).join("")}</select></label><label class="tool-field">Category<select id="asset-category"><option value="all">All categories</option><option value="favourites">Favourites</option></select></label></details><div class="artwork-view-heading"><button type="button" id="asset-back" hidden aria-label="Back to all artwork categories">‹ All categories</button><span id="asset-count" role="status" aria-live="polite"></span></div><div id="asset-load-status" class="muted" role="status">Loading artwork…</div><div id="asset-library"></div><button type="button" id="asset-more" hidden>Show more</button><p class="artwork-note">Select an illustration to add it. Use the star to save a favourite.</p>`;
    $("#add-panel").prepend(host);
    function allAssets() {
      return assets;
    }
    function categories() {
      return [...new Set(allAssets().map((m) => m.category))].sort((a, b) => {
        const ai = categoryOrder.indexOf(a),
          bi = categoryOrder.indexOf(b);
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.localeCompare(b);
      });
    }
    function updateOptions() {
      const value = $("#asset-category").value;
      $("#asset-category").innerHTML =
        '<option value="all">All categories</option><option value="favourites">Favourites</option>' +
        categories()
          .map((c) => `<option value="${esc(c)}">${esc(c)}</option>`)
          .join("");
      $("#asset-category").value =
        categories().includes(value) || ["all", "favourites"].includes(value)
          ? value
          : "all";
    }
    function matching() {
      const query = $("#asset-search").value.trim().toLocaleLowerCase(),
        collection = $("#asset-collection").value,
        category = $("#asset-category").value;
      return allAssets().filter(
        (m) =>
          (!query ||
            query
              .split(/\s+/)
              .every((term) =>
                [m.name, m.category, m.collection, ...(m.tags || [])]
                  .join(" ")
                  .toLocaleLowerCase()
                  .includes(term),
              )) &&
          (collection === "all" || m.collection === collection) &&
          (category === "all" ||
            (category === "favourites" && favourites.includes(m.id)) ||
            m.category === category),
      );
    }
    function card(m) {
      return `<div class="artwork-tile"><button type="button" class="artwork-add" data-tool="asset" data-asset="${esc(m.id)}" aria-label="Add ${esc(m.name)}" title="${esc(m.name)}"><img src="${esc(m.thumbnail || m.src)}" alt="" loading="lazy" decoding="async"><span>${esc(m.name)}</span></button><button type="button" class="artwork-favourite" data-tool="favourite" data-asset="${esc(m.id)}" aria-label="${favourites.includes(m.id) ? "Remove" : "Add"} ${esc(m.name)} ${favourites.includes(m.id) ? "from" : "to"} favourites" aria-pressed="${favourites.includes(m.id)}">${favourites.includes(m.id) ? "★" : "☆"}</button></div>`;
    }
    function render() {
      if (loading && !assets.length) {
        $("#asset-library").innerHTML = "";
        $("#asset-more").hidden = true;
        return;
      }
      const items = matching(),
        category = $("#asset-category").value,
        grouped = category === "all" && !$("#asset-search").value.trim();
      $("#asset-count").textContent =
        `${items.length} ${items.length === 1 ? "illustration" : "illustrations"}`;
      $("#asset-back").hidden = category === "all";
      $("#asset-more").hidden = grouped || items.length <= limit;
      if (!items.length) {
        $("#asset-library").innerHTML =
          `<div class="artwork-empty"><strong>${loading ? "Loading illustrations…" : "No matching artwork"}</strong><p>${loading ? "Your editor is ready to use." : "Try another word, or clear the filters."}</p>${loading ? "" : '<button type="button" data-artwork-action="reset">Clear filters</button>'}</div>`;
        return;
      }
      if (grouped)
        $("#asset-library").innerHTML = categories()
          .map((c) => {
            const group = items.filter((m) => m.category === c);
            if (!group.length) return "";
            return `<section class="artwork-group" aria-label="${esc(c)}"><div class="artwork-group-heading"><h4>${esc(c)} <span>${group.length}</span></h4>${group.length > 3 ? `<button type="button" data-artwork-category="${esc(c)}" aria-label="See all ${esc(c)}">See all ›</button>` : ""}</div><div class="artwork-grid">${group.slice(0, 3).map(card).join("")}</div></section>`;
          })
          .join("");
      else
        $("#asset-library").innerHTML =
          `<div class="artwork-grid">${items.slice(0, limit).map(card).join("")}</div>`;
    }
    function resetPage() {
      limit = 30;
      render();
    }
    scope.listen($("#asset-search"), "input", resetPage);
    scope.listen($("#asset-category"), "change", resetPage);
    scope.listen($("#asset-collection"), "change", resetPage);
    $("#asset-back").onclick = () => {
      $("#asset-category").value = "all";
      resetPage();
      $("#asset-search").focus();
    };
    $("#asset-more").onclick = () => {
      const previous = limit;
      limit += 30;
      render();
      $("#asset-library").querySelectorAll(".artwork-add")[previous]?.focus({
        preventScroll: true,
      });
    };
    scope.listen(host, "click", async (e) => {
      const category = e.target.closest("[data-artwork-category]");
      if (category) {
        $("#asset-category").value = category.dataset.artworkCategory;
        resetPage();
        $("#asset-back").focus({
          preventScroll: true,
        });
        $(".library-panel").scrollTop = 0;
        return;
      }
      if (e.target.closest('[data-artwork-action="reset"]')) {
        $("#asset-search").value = "";
        $("#asset-category").value = "all";
        $("#asset-collection").value = "all";
        resetPage();
        $("#asset-search").focus();
        return;
      }
      const b = e.target.closest("[data-asset]");
      if (!b) return;
      const m = allAssets().find((m) => m.id === b.dataset.asset);
      if (!m) return;
      if (b.dataset.tool === "favourite") {
        favourites = favourites.includes(m.id)
          ? favourites.filter((id) => id !== m.id)
          : [...favourites, m.id];
        try {
          localStorage.setItem(
            "vizha-studio-favourites",
            JSON.stringify(favourites),
          );
        } catch {
          api.message("Favourites could not be saved on this device.", "error");
        }
        render();
        host
          .querySelector(
            `[data-tool="favourite"][data-asset="${CSS.escape(m.id)}"]`,
          )
          ?.focus({
            preventScroll: true,
          });
        return;
      }
      b.disabled = true;
      try {
        const image = new Image();
        image.src = m.src;
        await image.decode();
        if (scope.disposed) return;
        if (api.add(m) !== null)
          api.message(`${m.name} added. Drag it into place.`);
      } catch {
        if (!scope.disposed)
          api.message(
            "This illustration could not load. Please try again.",
            "error",
          );
      } finally {
        if (!scope.disposed) b.disabled = false;
      }
    });
    scope.listen(
      host,
      "error",
      (e) => {
        if (e.target.tagName !== "IMG") return;
        e.target.hidden = true;
        const b = e.target.closest(".artwork-add");
        if (b)
          b.title =
            "Preview unavailable. Select to try loading the illustration.";
      },
      true,
    );
    async function load() {
      if (loading && load.pending) return;
      load.pending = true;
      loading = true;
      $("#asset-load-status").hidden = false;
      $("#asset-load-status").innerHTML = skeletonMarkup("artwork");
      try {
        const data = await services.VizhaNetwork.json(
          "/assets/artwork/catalogue.json",
        );
        if (scope.disposed) return;
        if (!Array.isArray(data.assets)) throw Error();
        const ids = new Set();
        assets = data.assets.filter((m) => {
          if (
            !m ||
            typeof m.id !== "string" ||
            !/^[-a-z0-9]+$/.test(m.id) ||
            ids.has(m.id) ||
            typeof m.name !== "string" ||
            typeof m.category !== "string" ||
            !collections.some(([c]) => c === m.collection) ||
            !/^\/assets\/artwork\/[-a-z0-9]+\.webp$/.test(m.src) ||
            !/^\/assets\/artwork\/thumbs\/[-a-z0-9]+\.webp$/.test(
              m.thumbnail,
            ) ||
            !Number.isFinite(m.width) ||
            !Number.isFinite(m.height) ||
            m.width <= 0 ||
            m.height <= 0
          )
            return false;
          ids.add(m.id);
          m.tags = Array.isArray(m.tags)
            ? m.tags.filter((t) => typeof t === "string")
            : [];
          return true;
        });
        $("#asset-load-status").hidden = true;
      } catch {
        if (scope.disposed) return;
        api.message(
          "The illustration library could not load. Please try again.",
          "error",
        );
        $("#asset-load-status").innerHTML =
          'The illustration library could not load. <button type="button" id="asset-retry">Try again</button>';
        $("#asset-retry").onclick = load;
      }
      load.pending = false;
      loading = false;
      updateOptions();
      render();
    }
    updateOptions();
    render();
    load();
  };
}
