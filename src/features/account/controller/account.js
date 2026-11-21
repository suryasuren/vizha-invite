import { skeletonMarkup } from "../../../lib/loading-skeleton.js";
import {
  loadCatalogue as fetchCatalogue,
  assetURL,
} from "../../storefront/catalogue-client";
import { notify } from "@/lib/notifications";
export default function initialize(scope) {
  const $ = (selector) => scope.querySelector(selector);
  const icon = (name) => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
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
  const preferenceKey = "vow-and-bloom-language-v1";
  const languages = ["all", "ta", "te", "kn", "ml", "hi", "en"];
  const views = {
    overview: [
      "Your invitations, orders and personal details, together.",
      "My account",
    ],
    saved: [
      "Keep your favourite designs close, ready for your next celebration.",
      "Saved designs",
    ],
    invitations: [
      "A home for the invitations you make your own.",
      "My invitations",
    ],
    orders: [
      "Your purchases and payment details, all in one place.",
      "Order history",
    ],
    settings: [
      "Your contact details and the little things that make it personal.",
      "Profile & preferences",
    ],
  };
  let saved = readSaved();
  let products = [];
  let loaded = false;
  let loading = false;
  let removedId = null;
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
  }
  function route(focus = false) {
    const key = location.hash.slice(1);
    const view = Object.hasOwn(views, key) ? key : "overview";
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
      scope.motion.enter($(".account-main"));
    currentView = view;
    if (focus) {
      $("#page-title").focus({
        preventScroll: true,
      });
    }
  }
  function emptyShortlist() {
    return `<div class="shortlist-empty">${icon("heart")}<div><h3>Keep the ones that catch your heart.</h3><p>Tap the heart on an invitation to save it here. Come back and choose together.</p><a href="/#collection">Find your favourites ${icon("arrow")}</a></div></div>`;
  }
  function card(p) {
    const name = escapeHTML(p.name);
    const link = `/?design=${p.id}#collection`;
    return `<article class="saved-design"><a class="saved-art" href="${link}" aria-label="View ${name}"><img src="${escapeHTML(assetURL(p.image))}" alt="${name}" width="600" height="900" loading="lazy"></a><small>${escapeHTML(p.languageLabel)} · E-invitation card</small><h3><a href="${link}">${name}</a></h3><div class="saved-actions"><a href="${link}" aria-label="View ${name}">View design ${icon("arrow")}</a><button type="button" data-remove="${p.id}" aria-label="Remove ${name} from saved designs">${icon("heart")}</button></div></article>`;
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
    $("#recent-designs").innerHTML = saved.size
      ? missingNotice + selected.slice(0, 3).map(card).join("")
      : emptyShortlist();
  }
  async function loadCatalogue() {
    if (loading) return;
    loading = true;
    for (const container of ["#saved-designs", "#recent-designs"])
      $(container).innerHTML =
        skeletonMarkup;
    try {
      const data = await fetchCatalogue(scope);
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
      if (!scope.disposed)
        notify("We couldn’t load the designs. Please try again.");
      loaded = false;
      for (const container of ["#saved-designs", "#recent-designs"])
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
    const next = new Set(saved);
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
  const preference = $("#preferred-language");
  try {
    const stored = localStorage.getItem(preferenceKey);
    if (languages.includes(stored)) preference.value = stored;
  } catch {}
  function updatePreferenceLink() {
    $("#browse-preference").href =
      preference.value === "all"
        ? "/#collection"
        : `/?language=${encodeURIComponent(preference.value)}#collection`;
  }
  scope.listen(preference, "change", () => {
    updatePreferenceLink();
    $("#preference-status").textContent = "";
  });
  scope.listen($("#preference-form"), "submit", (event) => {
    event.preventDefault();
    try {
      localStorage.setItem(preferenceKey, preference.value);
      $("#preference-status").textContent =
        "Preference saved in this browser. Use “Browse matching designs” to explore.";
    } catch {
      $("#preference-status").textContent =
        "Your browser couldn’t save this preference. You can still browse matching designs.";
      notify($("#preference-status").textContent);
    }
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
  updatePreferenceLink();
  loadCatalogue();
}
