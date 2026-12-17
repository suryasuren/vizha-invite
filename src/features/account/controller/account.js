import { skeletonMarkup } from "../../../lib/loading-skeleton.js";
import { responsiveImageAttributes } from "../../../lib/responsive-image.js";
import {
  loadCatalogue as fetchCatalogue,
  assetURL,
} from "../../storefront/catalogue-client";
import { notify } from "@/lib/notifications";
const price = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});
export default function initialize(scope, onCatalogue) {
  const $ = (selector) => scope.querySelector(selector);
  const icon = (name) =>
    `<svg aria-hidden="true"><use href="#account-${name}"/></svg>`;
  const escapeHTML = (value) =>
    String(value).replace(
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
  const savedKey = "vow-and-bloom-saved-v1";
  const views = {
    profile: "Your profile",
    saved: "Saved designs",
    orders: "Order history",
  };
  let saved = readSaved();
  let products = [];
  let catalogueFailed = false;
  let loading = false;
  let removedId = null;
  let undoTimer;
  let currentView;
  function readSaved() {
    try {
      const value = JSON.parse(localStorage.getItem(savedKey) || "[]");
      return new Set(
        Array.isArray(value) ? value.filter(Number.isInteger) : [],
      );
    } catch {
      return new Set();
    }
  }
  function saveSet(next) {
    try {
      localStorage.setItem(savedKey, JSON.stringify([...next]));
      saved = next;
      return true;
    } catch {
      notify(
        "Your browser couldn’t save this change. Your shortlist hasn’t changed.",
      );
      return false;
    }
  }
  function toast(message, undo) {
    $("#undo-message").textContent = message;
    $("#undo-remove").hidden = !undo;
    $("#undo-toast").hidden = false;
    scope.clearTimeout(undoTimer);
    undoTimer = scope.setTimeout(() => {
      $("#undo-toast").hidden = true;
    }, 8000);
  }
  function route(focus = false) {
    const key = location.hash.slice(1);
    const view = Object.hasOwn(views, key)
      ? key
      : key === "invitations"
        ? "orders"
        : "profile";
    const dashboard = view === "profile";
    $("#dashboard-greeting").hidden = !dashboard;
    $("#page-eyebrow").hidden = !dashboard;
    $('[data-view="profile"]').hidden = dashboard;
    $("#account-section-title").hidden = dashboard;
    $("#account-section-title").textContent = views[view];
    for (const panel of scope.querySelectorAll("[data-panel]"))
      panel.hidden = panel.dataset.panel !== view;
    document.title = views[view] + " — Vizha Invites";
    if (currentView && currentView !== view)
      scope.motion.enter($(`[data-panel="${view}"]`));
    currentView = view;
    if (focus) {
      $("#page-title").focus({ preventScroll: true });
      $("#page-title").scrollIntoView({ block: "nearest" });
    }
  }
  function card(p) {
    const name = escapeHTML(p.name);
    const link = `/?design=${p.id}#collection`;
    const image = responsiveImageAttributes(
      assetURL(p.image),
      600,
      900,
      "(max-width: 600px) 64px, 96px",
    );
    return `<article class="saved-design">
      <a class="saved-art" href="${link}" aria-label="View ${name}"><img ${image} alt="" width="600" height="900" loading="lazy" decoding="async"></a>
      <div class="saved-info">
        <h3><a href="${link}">${name}</a></h3>
        <small>${escapeHTML(p.languageLabel)} · ${escapeHTML(price.format(p.price).replace(/\.00$/, ""))}</small>
      </div>
      <div class="saved-actions">
        <a class="saved-primary" href="${link}" aria-label="Preview ${name}">Preview ${icon("arrow")}</a>
        <button type="button" data-remove="${p.id}" aria-label="Remove ${name} from saved designs" title="Remove from favourites">${icon("heart")}</button>
      </div>
    </article>`;
  }
  function render() {
    const badge = $(".saved-count");
    badge.textContent = saved.size;
    badge.hidden = !saved.size;
    $(".shortlist-empty").hidden = saved.size > 0;
    $("#saved-collection").hidden = !saved.size;
    const list = $("#saved-designs");
    if (!saved.size) {
      list.innerHTML = "";
      return;
    }
    $("#saved-summary").textContent =
      `${saved.size} favourite${saved.size === 1 ? "" : "s"}`;
    if (loading) {
      list.innerHTML = skeletonMarkup("saved", Math.min(6, saved.size));
      return;
    }
    if (catalogueFailed) {
      list.innerHTML =
        '<div class="notice">We couldn’t load the designs. Your saved list is still here.<button type="button" class="button button-outline" data-retry>Try again</button></div>';
      return;
    }
    const selected = products.filter((p) => saved.has(p.id));
    const missing = saved.size - selected.length;
    const missingNotice = missing
      ? `<p class="notice">${missing} saved design${missing === 1 ? " is" : "s are"} no longer listed in the current collection. Your saved list has been kept.</p>`
      : "";
    list.innerHTML = missingNotice + selected.map(card).join("");
  }
  async function loadCatalogue() {
    if (loading) return;
    loading = true;
    render();
    try {
      const data = await fetchCatalogue(scope);
      if (scope.disposed) return;
      if (!Array.isArray(data.products)) throw new Error("Invalid catalogue");
      products = data.products.filter(
        (p) =>
          Number.isInteger(p.id) &&
          typeof p.name === "string" &&
          typeof p.languageLabel === "string" &&
          typeof p.image === "string",
      );
      catalogueFailed = false;
      onCatalogue?.(products);
    } catch {
      if (scope.disposed) return;
      if (saved.size) notify("We couldn’t load the designs. Please try again.");
      catalogueFailed = true;
    } finally {
      loading = false;
      if (!scope.disposed) render();
    }
  }
  scope.listen(document, "click", (event) => {
    if (event.target.closest("[data-retry]")) loadCatalogue();
    const button = event.target.closest("[data-remove]");
    if (!button) return;
    const id = Number(button.dataset.remove);
    const next = new Set(readSaved());
    next.delete(id);
    if (!saveSet(next)) return;
    removedId = id;
    const panel = button.closest("[data-panel]");
    const buttons = [...panel.querySelectorAll("[data-remove]")];
    const index = buttons.indexOf(button);
    render();
    const remaining = panel.querySelectorAll("[data-remove]");
    (
      remaining[Math.min(index, remaining.length - 1)] || $("#page-title")
    ).focus({
      preventScroll: true,
    });
    toast("Design removed from your shortlist.", true);
  });
  scope.listen($("#undo-remove"), "click", () => {
    if (removedId === null) return;
    const next = new Set(readSaved());
    next.add(removedId);
    if (!saveSet(next)) return;
    const restoredId = removedId;
    removedId = null;
    render();
    $("#undo-toast").hidden = true;
    const panel = scope.querySelector("[data-panel]:not([hidden])");
    (
      panel.querySelector(`[data-remove="${restoredId}"]`) || $("#page-title")
    ).focus({
      preventScroll: true,
    });
  });
  scope.listen($("#dismiss-undo"), "click", () => {
    $("#undo-toast").hidden = true;
    $("#page-title").focus({
      preventScroll: true,
    });
  });
  // The account uses its own saved-design panel, without mounting the storefront editor.
  const menu = $("#menu-dialog");
  const toggle = $(".menu-toggle");
  scope.listen(toggle, "click", () => {
    menu.showModal();
    toggle.setAttribute("aria-expanded", "true");
    document.body.classList.add("dialog-open");
  });
  scope.listen(menu, "close", () => {
    toggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("dialog-open");
  });
  scope.listen(menu, "click", (event) => {
    if (event.target.closest("a, [data-close]") || event.target === menu)
      menu.close();
  });
  scope.listen($(".saved-trigger"), "click", () => {
    if (location.hash === "#saved") route(true);
    else location.hash = "saved";
  });
  for (const link of scope.querySelectorAll(
    'a[href="/account/"], a[href="/account/#saved"]',
  )) {
    scope.listen(link, "click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      event.preventDefault();
      const hash = link.hash || "#profile";
      if (location.hash === hash) route(true);
      else location.hash = hash;
    });
  }
  for (const link of scope.querySelectorAll("a[data-info]")) {
    scope.listen(link, "click", (event) => {
      event.preventDefault();
      scope.navigate(
        link.dataset.info === "language" ? "/#languages" : "/#invitation-steps",
      );
    });
  }
  scope.listen(window, "hashchange", () => route(true));
  scope.listen(window, "storage", (event) => {
    if (event.key === savedKey || event.key === null) {
      saved = readSaved();
      render();
    }
  });
  scope.listen(window, "pageshow", () => {
    saved = readSaved();
    render();
  });
  scope.listen(
    document,
    "error",
    (event) => {
      if (
        !(event.target instanceof HTMLImageElement) ||
        !event.target.closest(".saved-art")
      )
        return;
      event.target.hidden = true;
      const fallback = document.createElement("span");
      fallback.textContent = "No preview";
      fallback.className = "art-fallback";
      event.target.parentElement.append(fallback);
    },
    true,
  );
  route();
  loadCatalogue();
}
