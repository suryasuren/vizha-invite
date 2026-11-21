import { notify, dismissNotification } from "@/lib/notifications";
import {
  isImportedTemplate,
  importedFields,
  importedDocument,
  importedLinkError,
} from "./imported-template.js";
import { createInvitation, textSnapshot, wording } from "./storage";
import {
  ensureTemplate,
  cancelTemplateLoad,
} from "../storefront/catalogue-client.js";

export function initializeQuickEditor(
  scope,
  services,
  { products, escapeHTML: esc, formatPrice, fit, invitationDialog, onBack },
) {
  const $ = (selector) => scope.querySelector(selector);
  const core = services.VizhaStudio;
  const store = services.cart;
  const dialog = $("#content-dialog");
  let active = null;
  let content = null;
  let product = null;
  let opener = null;
  let unsaved = false;
  let previewItem = null;
  let cartConfirmed = false;
  let committing = false;
  const drafts = new Map();
  let openRequest = 0;
  scope.listen(dialog, "close", () => {
    openRequest++;
    cancelTemplateLoad(scope);
  });
  const sample = (p, language) =>
    services.InvitationPreview.content(p, language);
  const find = (id) => products.find((p) => p.id === Number(id));
  function error(message) {
    const target = $("#personalization-status") || $("#cart-status");
    if (target) target.textContent = message;
    if (message) notify(message, "error", "personalization");
    else dismissNotification("personalization");
  }
  function updateWording(key, value) {
    if (key.startsWith("template-") && content.templateValues)
      content.templateValues[key.slice(9)] = value;
    else if (key.startsWith("person-"))
      content.people[Number(key.slice(7))] = value;
    else if (key.startsWith("label-"))
      content.detailLabels[key.slice(6)] = value;
    else content[key] = value;
  }
  function ensureSession() {
    if (active && content && product) return;
    // React refresh/effect replay can retain an open dialog while replacing its
    // controller. Reconnect it to the same working copy before accepting input.
    if (!product || String(product.id) !== dialog.dataset.productId)
      product = find(dialog.dataset.productId);
    const language = dialog.dataset.invitationLanguage;
    const initial = product && sample(product, language);
    if (!initial)
      throw Error("Please reopen this invitation to continue personalizing.");
    const item = dialog.dataset.invitationEditId
      ? store.working(dialog.dataset.invitationEditId)
      : null;
    content = wording(initial, item?.basic);
    dialog
      .querySelectorAll("[data-wording]")
      .forEach((input) => updateWording(input.dataset.wording, input.value));
    active =
      item || createInvitation(product.id, language, textSnapshot(content));
    active.basic = textSnapshot(content);
    drafts.set(`${product.id}:${language}`, active);
    dialog.dataset.invitationEditId = active.id;
  }
  function save(validateLinks = false) {
    ensureSession();
    if (validateLinks && isImportedTemplate(product)) {
      const message = importedLinkError(content, product);
      if (message) throw Error(message);
    }
    unsaved = true;
    active.basic = textSnapshot(content);
    if (isImportedTemplate(product))
      active.document = importedDocument(content, product);
    store.saveWorking(active);
    unsaved = false;
  }
  function field(key, label, value, limit = 500) {
    return `<label class="editor-field" for="quick-${key}"><span>${label}</span><textarea id="quick-${key}" data-wording="${key}" rows="${key === "closing" ? 2 : 1}" maxlength="${limit}" lang="${active.language}" dir="auto">${esc(value)}</textarea></label>`;
  }
  function resetCartConfirmation() {
    if (!cartConfirmed) return;
    cartConfirmed = false;
    const button = $("[data-quick-add]");
    button.removeAttribute("aria-disabled");
    delete button.dataset.cartState;
    button.innerHTML = `<span>${active.cartRevision ? "Update cart" : "Add to cart"}</span><span class="quick-cart-price">${formatPrice(product.price)}</span>`;
  }
  function confirmCart(updating) {
    cartConfirmed = true;
    const button = $("[data-quick-add]");
    button.dataset.cartState = "saved";
    // Keep keyboard focus on the confirmation; repeated submissions are ignored.
    button.setAttribute("aria-disabled", "true");
    button.innerHTML = `<span class="quick-cart-confirmation"><svg class="quick-cart-check" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4.5 10 3.5 3.5 7.5-7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${updating ? "Cart updated" : "Added to cart"}</span></span>`;
    error("");
    window.dispatchEvent(
      new CustomEvent("vizha:cart-change", {
        detail: {
          message: updating
            ? "Your invitation has been updated."
            : "Your invitation has been added to the cart.",
        },
      }),
    );
    notify(
      updating
        ? "Your invitation has been updated in your cart."
        : "Added to your cart.",
      "success",
      "cart-added",
      { action: { label: "View cart", run: () => cart() } },
    );
  }
  function renderWording() {
    if (isImportedTemplate(product)) {
      invitationDialog.refreshArtwork();
      return;
    }
    const tree = document.createElement("template");
    tree.innerHTML = core.template(product, active.language, content);
    const next = tree.content.firstElementChild;
    const art = $("#editor-art .live-invitation");
    art.className = next.className;
    art.style.cssText = next.style.cssText;
    art
      .querySelector(".invitation-wording")
      .replaceWith(next.querySelector(".invitation-wording"));
    fit(art);
  }
  function importedForm(pageIndex) {
    $("#personalize-form").innerHTML = importedFields(pageIndex, product)
      .map((item) =>
        field(
          `template-${item.id}`,
          item.label,
          content.templateValues[item.id],
          item.link ? 1000 : 500,
        ),
      )
      .join("");
    $("#personalize-form").scrollTop = 0;
  }
  async function open(p, language, item) {
    if (!p) return;
    const request = ++openRequest;
    if (item?.document && isImportedTemplate(p))
      p = { ...p, templateDocument: item.document };
    try {
      p = await ensureTemplate(scope, p);
    } catch (e) {
      if (!scope.disposed && e.name !== "AbortError") error(e.message);
      return;
    }
    if (scope.disposed || request !== openRequest) return;
    if (p.languages && !p.languages.includes(language))
      language = p.languages[0];
    cartConfirmed = false;
    const remembered = drafts.get(`${p.id}:${language}`);
    if (!item && previewItem?.design === p.id) {
      item =
        remembered?.id === previewItem.id
          ? remembered
          : {
              ...previewItem,
              language,
              basicLanguage: language,
              basic: textSnapshot(sample(p, language)),
            };
    }
    item ||= remembered;
    previewItem = null;
    product = p;
    content = wording(sample(p, language), item?.basic);
    active = item || createInvitation(p.id, language, textSnapshot(content));
    dialog.dataset.invitationEditId = active.id;
    drafts.set(`${p.id}:${language}`, active);
    const hasAge = Boolean(sample(p, language).age);
    const names = content.people
      .map((name, i) =>
        field(
          `person-${i}`,
          content.people.length === 1 ? "Name" : `Name ${i + 1}`,
          name,
          180,
        ),
      )
      .join("");
    const people =
      content.people.length > 1 || hasAge
        ? `<div class="quick-field-row${hasAge && content.people.length === 1 ? " quick-name-age" : ""}">${names}${hasAge ? field("age", "Age", content.age, 12) : ""}</div>`
        : names;
    const fields =
      field("kicker", "Opening line", content.kicker) +
      field("heading", "Invitation heading", content.heading) +
      people +
      `<div class="quick-field-row">${field("date", "Date", content.date)}${field("time", "Time", content.time)}</div>` +
      field("place", "Venue", content.place) +
      field("closing", "Closing message", content.closing);
    if (!dialog.open) opener = document.activeElement;
    invitationDialog.show({
      product: p,
      language,
      view: "personalize",
      art: core.template(p, language, content),
      renderPage: isImportedTemplate(p)
        ? (index) => core.template(p, language, content, index)
        : undefined,
      onPage: isImportedTemplate(p) ? importedForm : undefined,
      panel: `<span id="dialog-title" hidden>Personalize invitation</span><form id="personalize-form">${fields}<details class="quick-labels"><summary>Edit date, time &amp; venue labels</summary>${["date", "time", "place"].map((key) => field(`label-${key}`, `${{ date: "Date", time: "Time", place: "Venue" }[key]} label`, content.detailLabels[key], 60)).join("")}</details></form><footer class="quick-actions"><p id="personalization-status" role="status" aria-live="polite"></p><div class="quick-action-buttons"><button type="button" class="button button-outline" data-advanced aria-label="Advanced personalization in the studio"><span>Open studio</span><span aria-hidden="true">→</span></button><button type="submit" form="personalize-form" class="button button-primary" data-quick-add aria-live="polite" aria-atomic="true"><span>${active.cartRevision ? "Update cart" : "Add to cart"}</span><span class="quick-cart-price">${formatPrice(p.price)}</span></button></div><small>Fine-tune every detail in the studio.</small></footer>`,
    });
    renderWording();
    // Font loading must not delay the first usable frame or overwrite later input.
    document.fonts.ready.then(() => {
      if (!scope.disposed && dialog.dataset.view === "personalize")
        fit($("#editor-art .live-invitation"));
    });
    try {
      save();
    } catch (e) {
      error(e.message);
    }
  }
  function cart(message = "", replace = false) {
    if (location.pathname === "/cart/") {
      if (dialog.open) dialog.close();
      document.body.classList.remove("dialog-open");
      window.dispatchEvent(
        new CustomEvent("vizha:cart-change", { detail: { message } }),
      );
      $("#main")?.focus({ preventScroll: true });
    } else scope.navigate("/cart/", replace);
  }
  scope.listen(dialog, "input", (event) => {
    const key = event.target.dataset.wording;
    if (!key || dialog.dataset.view !== "personalize") return;
    try {
      ensureSession();
      resetCartConfirmation();
      updateWording(key, event.target.value);
      renderWording();
      save();
      error("");
    } catch (e) {
      error(e.message);
    }
  });
  scope.listen(dialog, "submit", async (event) => {
    if (event.target.id !== "personalize-form") return;
    event.preventDefault();
    if (cartConfirmed || committing) return;
    committing = true;
    const button = $("[data-quick-add]");
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    try {
      save(true);
      const updating = Boolean(active.cartRevision);
      await store.add(active);
      if (scope.disposed) return;
      for (const [key, draft] of drafts)
        if (draft.id === active.id) drafts.delete(key);
      drafts.set(`${active.design}:${active.language}`, active);
      // The cart commit is authoritative even if a subsequent working-copy write fails.
      try {
        store.saveWorking(active);
      } catch {}
      confirmCart(updating);
    } catch (e) {
      error(e.message);
    } finally {
      committing = false;
      if (!scope.disposed) {
        button.disabled = false;
        button.setAttribute("aria-busy", "false");
        if (cartConfirmed) button.focus({ preventScroll: true });
      }
    }
  });
  scope.listen(dialog, "click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    try {
      if (button.hasAttribute("data-quick-back")) {
        save();
        previewItem = active;
        onBack(product, active.language);
      }
      if (button.hasAttribute("data-advanced")) {
        save(true);
        scope.navigate(
          `/studio/?design=${active.design}&language=${active.language}&edit=${active.id}`,
        );
      }
    } catch (e) {
      error(e.message);
    }
  });
  scope.listen(dialog, "close", () => {
    previewItem = null;
    if (dialog.open || dialog.dataset.view !== "personalize") return;
    if (location.pathname === "/cart/" && active)
      ($(`[data-cart-edit="${CSS.escape(active.id)}"]`) || $("#main"))?.focus({
        preventScroll: true,
      });
    else if (opener?.isConnected && !dialog.contains(opener))
      opener.focus({ preventScroll: true });
  });
  scope.listen(dialog, "keydown", (event) => {
    if (event.key !== "Tab" || dialog.dataset.view !== "personalize") return;
    const controls = [
      ...dialog.querySelectorAll(
        "button,a[href],input,textarea,select,summary,[tabindex]",
      ),
    ].filter(
      (element) =>
        !element.disabled &&
        element.tabIndex >= 0 &&
        (!element.closest("details:not([open])") ||
          element.tagName === "SUMMARY") &&
        element.getClientRects().length,
    );
    if (!controls.length) return;
    const index = controls.indexOf(document.activeElement);
    event.preventDefault();
    controls[
      (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length
    ].focus();
  });
  scope.listen(window, "beforeunload", (event) => {
    if (!unsaved) return;
    try {
      save();
    } catch {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  scope.queueMicrotask(async () => {
    if (!dialog.open || dialog.dataset.view !== "personalize" || active) return;
    try {
      product = await ensureTemplate(scope, find(dialog.dataset.productId));
      if (
        scope.disposed ||
        !dialog.open ||
        dialog.dataset.view !== "personalize" ||
        active
      )
        return;
      ensureSession();
      await open(product, active.language, active);
    } catch (e) {
      if (!scope.disposed && e.name !== "AbortError") error(e.message);
    }
  });
  return {
    open,
    cart,
    previewDraft(id, language) {
      const remembered = drafts.get(`${id}:${language}`);
      if (previewItem?.design === id)
        return remembered?.id === previewItem.id ? remembered.basic : null;
      return remembered?.basic || null;
    },
    restore(params) {
      if (params.get("cart") === "1") {
        cart("", true);
        return true;
      }
      if (!params.has("edit")) return false;
      try {
        const item = store.working(params.get("edit"));
        if (!item || !find(item.design))
          throw Error(
            "This editing session is unavailable. Open your invitation from the cart.",
          );
        if (item.origin === "studio") {
          cart();
          return true;
        }
        open(find(item.design), item.language, item);
      } catch (e) {
        cart(e.message);
      }
      return true;
    },
  };
}
