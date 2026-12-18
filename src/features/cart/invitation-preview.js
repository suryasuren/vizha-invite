import { artworkReadiness } from "../../lib/browser/artwork-readiness.js";
import { wording } from "../personalization/storage";
import { fitInvitationWording } from "../personalization/fit-wording";

export function initializeCartPreview(scope, { store, core, preview, labels }) {
  const $ = (selector) => scope.querySelector(selector);
  const dialog = $("#content-dialog");
  const artwork = artworkReadiness(scope);
  let itemId;
  let opener;
  let pages = [];
  let renderPage;
  let revision = 0;
  const active = (version) =>
    !scope.disposed &&
    dialog.open &&
    dialog.dataset.view === "cart-preview" &&
    version === revision;
  const pageName = (index) =>
    index === 0 ? "Cover" : index === 1 ? "Details" : `Page ${index + 1}`;

  function fail(message) {
    $("#cart-preview-art").replaceChildren();
    $("#cart-preview-stage").setAttribute("aria-busy", "false");
    $("#cart-preview-message").textContent = message;
    $("#cart-preview-retry").hidden = false;
  }

  async function selectPage(index) {
    if (!renderPage || index < 0 || index >= pages.length) return;
    const version = ++revision;
    const stage = $("#cart-preview-stage");
    const art = $("#cart-preview-art");
    const name = pageName(index);
    stage.setAttribute("aria-busy", "true");
    stage.setAttribute("aria-label", `${name} preview`);
    $("#cart-preview-retry").hidden = true;
    $("#cart-preview-message").textContent = `Loading ${name.toLowerCase()}…`;
    $("#cart-preview-page-status").textContent =
      `${name} · Page ${index + 1} of ${pages.length}`;
    dialog.querySelectorAll("[data-cart-preview-page]").forEach((button, i) => {
      button.setAttribute("aria-pressed", String(i === index));
    });
    art.style.visibility = "hidden";
    dialog.style.setProperty(
      "--cart-preview-ratio",
      String(pages[index].ratio),
    );
    try {
      art.innerHTML = renderPage(index);
      await artwork.wait([
        document.fonts.ready,
        ...[...art.querySelectorAll("img")].map((image) => image.decode()),
      ]);
      if (!active(version)) return;
      fitInvitationWording(art.querySelector(".live-invitation"));
      art.style.visibility = "visible";
      stage.setAttribute("aria-busy", "false");
      $("#cart-preview-message").textContent = "";
    } catch {
      if (active(version))
        fail("The preview artwork couldn’t load. Please try again.");
    }
  }

  async function load() {
    const version = ++revision;
    artwork.reset();
    renderPage = null;
    pages = [];
    $("#cart-preview-art").replaceChildren();
    $("#cart-preview-pages").replaceChildren();
    $("#cart-preview-page-status").textContent = "";
    $("#cart-preview-stage").setAttribute("aria-busy", "true");
    $("#cart-preview-message").textContent = "Loading your saved invitation…";
    $("#cart-preview-retry").hidden = true;
    try {
      await store.refresh();
      if (!active(version)) return;
      const item = store.item(itemId);
      if (!item) throw new Error("This invitation is no longer in your cart.");
      const product = store.products.find(
        (product) => product.id === item.design,
      );
      $("#dialog-title").textContent = product?.name || "Your invitation";
      $("#cart-preview-description").textContent =
        `Your saved personalisation · ${labels[item.language] || item.language}`;
      if (item.document) {
        const documents = [item.document, ...(item.document.pages || [])].sort(
          (a, b) => a.pageOrder - b.pageOrder,
        );
        pages = documents.map((page) => ({ ratio: page.width / page.height }));
        renderPage = (index) => core.markup(documents[index]);
      } else {
        if (!product)
          throw new Error("This invitation’s artwork is unavailable.");
        const content = wording(
          preview.content(product, item.language),
          item.basic,
        );
        pages = Array.from({ length: product.pageCount || 1 }, () => ({
          ratio: 2 / 3,
        }));
        renderPage = (index) =>
          core.template(product, item.language, content, index);
      }
      $("#cart-preview-pages").hidden = pages.length < 2;
      pages.forEach((_, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.cartPreviewPage = String(index);
        button.textContent = pageName(index);
        button.setAttribute("aria-controls", "cart-preview-stage");
        button.setAttribute("aria-pressed", String(index === 0));
        $("#cart-preview-pages").append(button);
      });
      await selectPage(0);
    } catch (error) {
      if (active(version))
        fail(
          error.message || "Your invitation couldn’t load. Please try again.",
        );
    }
  }

  scope.listen(dialog, "click", (event) => {
    if (dialog.dataset.view !== "cart-preview") return;
    const button = event.target.closest("button");
    if (button?.hasAttribute("data-cart-preview-page"))
      void selectPage(Number(button.dataset.cartPreviewPage));
    if (button?.id === "cart-preview-retry") void load();
  });
  scope.listen(dialog, "close", () => {
    if (dialog.dataset.view !== "cart-preview" || dialog.open) return;
    revision++;
    artwork.reset();
    pages = [];
    renderPage = null;
    $("#dialog-content").replaceChildren();
    const target = opener?.isConnected
      ? opener
      : $(`[data-cart-preview="${CSS.escape(itemId)}"]`) || $("#main");
    target?.focus({ preventScroll: true });
    dialog.style.removeProperty("--cart-preview-ratio");
    opener = null;
  });
  scope.onDispose(() => {
    revision++;
    if (dialog.dataset.view === "cart-preview" && dialog.open) dialog.close();
    pages = [];
    renderPage = null;
    opener = null;
  });

  return {
    open(id, trigger) {
      itemId = id;
      opener = trigger;
      dialog.dataset.view = "cart-preview";
      $("#dialog-content").innerHTML =
        `<section class="cart-invitation-preview">
        <header><h2 id="dialog-title">Your invitation</h2><p id="cart-preview-description">Your saved personalisation</p></header>
        <section id="cart-preview-stage" aria-label="Invitation preview" aria-busy="true">
          <div id="cart-preview-art"></div>
          <div class="cart-preview-feedback"><p id="cart-preview-message" role="status"></p><button type="button" id="cart-preview-retry" hidden>Try again</button></div>
        </section>
        <footer><div id="cart-preview-pages" role="group" aria-label="Invitation pages"></div><p id="cart-preview-page-status" role="status"></p></footer>
      </section>`;
      if (!dialog.open) dialog.showModal();
      document.body.classList.add("dialog-open");
      $(".dialog-close").focus({ preventScroll: true });
      void load();
    },
  };
}
