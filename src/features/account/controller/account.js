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
export default function initialize(scope) {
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
    profile: ["The details that make this space yours.", "Your profile"],
    saved: ["A few favourites. One perfect invitation.", "Saved designs"],
    orders: [
      "Your celebrations, with every detail accounted for.",
      "Order history",
    ],
  };
  let saved = readSaved();
  let products = [];
  let loaded = false;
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
    scope.querySelectorAll("[data-view]").forEach((link) => {
      if (link.dataset.view === view) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    // Keep the selected section visible in the horizontal navigation on phones,
    // including direct links and browser back/forward, without scrolling the page.
    const tabs = $(".account-tabs");
    const active = tabs.querySelector('[aria-current="page"]');
    if (tabs.scrollWidth > tabs.clientWidth) {
      const bounds = tabs.getBoundingClientRect();
      const selected = active.getBoundingClientRect();
      if (selected.left < bounds.left)
        tabs.scrollLeft += selected.left - bounds.left - 4;
      else if (selected.right > bounds.right)
        tabs.scrollLeft += selected.right - bounds.right + 4;
    }
    scope
      .querySelectorAll("[data-panel]")
      .forEach((panel) => (panel.hidden = panel.dataset.panel !== view));
    $("#page-eyebrow").textContent = views[view][0];
    $("#page-title").textContent = views[view][1];
    document.title = `${views[view][1].replace(/\.$/, "")} — Vizha Invites`;
    if (currentView && currentView !== view)
      scope.motion.enter($(`[data-panel="${view}"]`));
    currentView = view;
    if (focus) {
      $("#page-title").focus({
        preventScroll: true,
      });
    }
  }
  function emptyShortlist() {
    return `<div class="shortlist-empty"><img class="account-empty-art" ${responsiveImageAttributes("/assets/catalogue-lotus.png", 1536, 1024, "150px")} width="150" height="105" loading="lazy" decoding="async" alt=""><h3>Keep a little inspiration.</h3><p>Save the invitations you love with a tap of the heart. They’ll be waiting here when you’re ready.</p><a class="button button-primary" href="/e-invitations/">Explore invitations ${icon("arrow")}</a></div>`;
  }
  function card(p) {
    const name = escapeHTML(p.name);
    const link = `/?design=${p.id}#collection`;
    const image = responsiveImageAttributes(
      assetURL(p.image),
      600,
      900,
      "(max-width: 700px) 40vw, (max-width: 1000px) 30vw, 260px",
    );
    return `<article class="saved-design"><a class="saved-art" href="${link}" aria-label="View ${name}"><img ${image} alt="${name}" width="600" height="900" loading="lazy" decoding="async"></a><h3><a href="${link}">${name}</a></h3><small>${escapeHTML(p.languageLabel)} · ${escapeHTML(price.format(p.price).replace(/\.00$/, ""))}</small><div class="saved-actions"><a href="${link}" aria-label="Preview ${name}">Preview ${icon("arrow")}</a><button type="button" data-remove="${p.id}" aria-label="Remove ${name} from saved designs">${icon("heart")}</button></div></article>`;
  }
  function render() {
    scope
      .querySelectorAll("[data-saved-count]")
      .forEach((el) => (el.textContent = saved.size));
    $("#saved-summary").textContent =
      `${saved.size} saved design${saved.size === 1 ? "" : "s"}`;
    if (!loaded) return;
    const selected = products.filter((p) => saved.has(p.id));
    const missing = saved.size - selected.length;
    const missingNotice = missing
      ? `<p class="notice">${missing} saved design${missing === 1 ? " is" : "s are"} no longer listed in the current collection. Your saved list has been kept.</p>`
      : "";
    $("#saved-designs").innerHTML = saved.size
      ? missingNotice + selected.map(card).join("")
      : emptyShortlist();
  }
  async function loadCatalogue() {
    if (loading) return;
    loading = true;
    for (const container of ["#saved-designs"])
      $(container).innerHTML = saved.size
        ? skeletonMarkup("saved", Math.min(6, saved.size))
        : emptyShortlist();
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
      loaded = true;
      render();
    } catch {
      if (scope.disposed) return;
      notify("We couldn’t load the designs. Please try again.");
      loaded = false;
      for (const container of ["#saved-designs"])
        $(container).innerHTML =
          '<div class="notice">We couldn’t load the designs. Your saved list is still here.<button type="button" class="button button-outline" data-retry>Try again</button></div>';
    } finally {
      loading = false;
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
      fallback.textContent =
        "Artwork unavailable. Open the design to try again.";
      fallback.className = "art-fallback";
      event.target.parentElement.append(fallback);
    },
    true,
  );
  route();
  render();
  loadCatalogue();
}
