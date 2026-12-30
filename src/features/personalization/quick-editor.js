import { editFieldText, fieldText } from "./field-text.js";
import { watchEditorViewport } from "@/lib/browser/editor-viewport.js";
import { editorSteps } from "./editor-steps.js";
import { initializeInvitationCalendar } from "./invitation-calendar.js";
import { editorSection, editorLabel } from "./editor-sections.js";
import { notify, dismissNotification } from "@/lib/notifications";
import {
  isImportedTemplate,
  importedFields,
  importedDocument,
  importedLinkError,
  importedTextLayers,
} from "./imported-template.js";
import {
  applyTemplateDate,
  isoDate,
  templateDateModel,
  templateDatePlacements,
} from "./template-dates.js";
import { createInvitation, textSnapshot, wording } from "./storage";
import {
  ensureTemplate,
  cancelTemplateLoad,
} from "../storefront/catalogue-client.js";

export function initializeQuickEditor(
  scope,
  services,
  {
    products,
    escapeHTML: esc,
    formatPrice,
    fit,
    invitationDialog,
    onBack,
    initialWording,
    readDraft,
    writeDraft,
  },
) {
  const $ = (selector) => scope.querySelector(selector);
  const core = services.VizhaStudio;
  const store = services.cart;
  const dialog = $("#content-dialog");
  watchEditorViewport(scope, dialog);
  initializeInvitationCalendar(scope, dialog);
  let active = null;
  let content = null;
  let product = null;
  let opener = null;
  let unsaved = false;
  let previewItem = null;
  let cartConfirmed = false;
  let committing = false;
  let editVersion = 0;
  let steps;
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
    const set = (fields, name) => {
      fields[name] = editFieldText(fields[name], value);
    };
    if (key.startsWith("template-") && content.templateValues)
      set(content.templateValues, key.slice(9));
    else if (key.startsWith("person-"))
      set(content.people, Number(key.slice(7)));
    else if (key.startsWith("label-")) set(content.detailLabels, key.slice(6));
    else set(content, key);
  }
  function ensureSession() {
    if (active && content && product) return;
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
    writeDraft?.(product.id, active.language, active.basic);
    unsaved = false;
  }
  function field(key, label, value, limit = 500) {
    return `<label class="editor-field" for="quick-${key}"><span>${esc(label)}</span><input type="text" id="quick-${key}" data-wording="${key}" maxlength="${limit}" lang="${active.language}" dir="auto" value="${esc(fieldText(value))}"></label>`;
  }
  function resetCartConfirmation(force = false) {
    if (!cartConfirmed && !force) return;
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
    button.setAttribute("aria-disabled", "true");
    button.innerHTML = `<span class="quick-cart-confirmation"><svg class="quick-cart-check" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m4.5 10 3.5 3.5 7.5-7.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${updating ? "Cart updated" : "Added to cart"}</span></span>`;
    error("");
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
  function dateLayers(language = dialog.dataset.invitationLanguage) {
    return importedTextLayers(product, language).map((layer) => ({
      ...layer,
      text: content.templateValues?.[layer.id] ?? layer.text,
    }));
  }
  function dateField(id, label, group, model) {
    const key = `quick-date-${esc(id)}`;
    return `<div class="editor-field editor-date">
      <span id="${key}-label">${esc(label)}</span>
      <div class="editor-date-value">
        <input type="date" id="${key}" aria-labelledby="${key}-label" data-date-group="${group}" value="${isoDate(model.groups[group]?.date)}">
        <button type="button" aria-label="Choose ${esc(label)}" aria-haspopup="dialog">
          <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2"/></svg>
        </button>
      </div>
    </div>`;
  }
  function section(title, fields, paired = false, page = 0) {
    const step = ["Names", "Date and time", "Venue"].includes(title)
      ? "Details"
      : title;
    const pageLabel =
      product.pageCount > 1 ? `<small>Page ${page + 1}</small>` : "";
    return fields
      ? `<fieldset class="quick-section" data-step="${step}" data-editor-page="${page}"><legend>${title}${pageLabel}</legend><div class="quick-fields${paired ? " paired" : ""}">${fields}</div></fieldset>`
      : "";
  }
  let datePlacements = new Map();
  function importedForm(language) {
    datePlacements = new Map();
    const model = templateDateModel(dateLayers(language), language);
    return Array.from({ length: product.pageCount || 1 }, (_, pageIndex) => {
      const items = importedFields(pageIndex, product, language);
      const placements = templateDatePlacements(
        model,
        items.map((item) => item.id),
      );
      const groups = {
        Names: [],
        "Date and time": [],
        Venue: [],
        Wording: [],
        Monogram: [],
        Links: [],
      };
      for (const item of items) {
        const place = placements.get(item.id);
        if (place) datePlacements.set(item.id, place);
        if (place?.mode === "hidden") continue;
        const value = content.templateValues[item.id];
        const label = editorLabel(item.label || "Text");
        if (place) {
          const name = place.group === "reception" ? "Reception date" : "Date";
          const dateLabel =
            place.mode === "before" || /^\s*\d{1,2}\s*$/.test(value || "")
              ? name
              : label.split(/[|·]/)[0].trim();
          groups["Date and time"].push(
            dateField(item.id, dateLabel, place.group, model),
          );
          if (place.mode !== "before") continue;
        }
        const group = item.link ? "Links" : editorSection(item.label);
        groups[group].push(
          field(`template-${item.id}`, label, value, item.link ? 1000 : 500),
        );
      }
      return Object.entries(groups)
        .map(([title, fields]) =>
          section(
            title,
            fields.join(""),
            title === "Monogram" ||
              (title === "Names" && fields.length === 2) ||
              (title === "Date and time" && fields.length === 2),
            pageIndex,
          ),
        )
        .join("");
    }).join("");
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
    const savedDraft = !item ? readDraft?.(p.id, language) : null;
    content = wording(
      sample(p, language),
      item ? item.basic : savedDraft || initialWording?.(p),
    );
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
      section("Names", people) +
      section(
        "Date and time",
        `<div class="quick-field-row">${field("date", "Date", content.date)}${field("time", "Time", content.time)}</div>`,
      ) +
      section("Venue", field("place", "Venue", content.place)) +
      section(
        "Wording",
        field("kicker", "Opening line", content.kicker) +
          field("heading", "Invitation heading", content.heading) +
          field("closing", "Closing message", content.closing),
      );
    if (!dialog.open) opener = document.activeElement;
    invitationDialog.show({
      product: p,
      language,
      view: "personalize",
      art: core.template(p, language, content),
      renderPage: isImportedTemplate(p)
        ? (index) => core.template(p, language, content, index)
        : undefined,
      onPage: (page) => {
        try {
          steps.page(page);
        } catch (e) {
          error(e.message);
        }
      },
      panel: `<header class="quick-heading">
        <h2 id="dialog-title">Personalize invitation</h2>
        <p>${isImportedTemplate(p) ? "Select text on the invitation to edit it here." : "See your changes as you type."}</p>
        <nav class="quick-steps" aria-label="Personalization steps"></nav>
      </header>
      <form id="personalize-form" aria-labelledby="dialog-title">${isImportedTemplate(p) ? importedForm(language) : `${fields}<details class="quick-labels" data-step="Wording"><summary>Edit date, time &amp; venue labels</summary>${["date", "time", "place"].map((key) => field(`label-${key}`, `${{ date: "Date", time: "Time", place: "Venue" }[key]} label`, content.detailLabels[key], 60)).join("")}</details>`}</form>
      <footer class="quick-actions">
        <p id="personalization-status" role="status" aria-live="polite"></p>
        <div class="quick-action-buttons">
          <button type="button" class="button button-outline" data-advanced aria-label="Advanced personalization in the studio"><span>Open studio</span><span aria-hidden="true">→</span></button>
          <button type="submit" form="personalize-form" class="button button-primary" data-quick-next>Save &amp; next <span aria-hidden="true">→</span></button>
          <button hidden type="submit" form="personalize-form" class="button button-primary" data-quick-add aria-live="polite" aria-atomic="true"><span>${active.cartRevision ? "Update cart" : "Add to cart"}</span><span class="quick-cart-price">${formatPrice(p.price)}</span></button>
        </div>
      </footer>`,
    });
    steps = editorSteps(dialog, invitationDialog, () => {
      save();
      error("");
    });
    renderWording();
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
  scope.listen(dialog, "click", (event) => {
    const layer = event.target.closest(
      "#editor-art .studio-object[data-layer]",
    );
    if (layer && !layer.closest(".invitation-page-outgoing")) {
      const id = layer.dataset.layer;
      const date = datePlacements.get(id);
      const input =
        $(`#quick-template-${CSS.escape(id)}`) ||
        (date &&
          $(`#personalize-form [data-date-group="${CSS.escape(date.group)}"]`));
      if (input) {
        try {
          steps.reveal(input.closest(".quick-section"));
        } catch (e) {
          error(e.message);
          return;
        }
        input.focus({ preventScroll: true });
        input
          .closest(".editor-field")
          .scrollIntoView({ block: "center", behavior: "instant" });
        if (input.hasAttribute("data-wording")) input.select();
      }
      return;
    }
  });
  scope.listen(dialog, "focusin", (event) => {
    if (event.target.closest("#personalize-form"))
      steps?.preview(event.target.closest(".quick-section"));
  });
  scope.listen(dialog, "input", (event) => {
    const group = event.target.dataset.dateGroup;
    if (group && dialog.dataset.view === "personalize") {
      try {
        ensureSession();
        editVersion++;
        resetCartConfirmation();
        const changes = applyTemplateDate(
          dateLayers(),
          dialog.dataset.invitationLanguage,
          group,
          event.target.value,
        );
        for (const [id, text] of Object.entries(changes)) {
          content.templateValues[id] = text;
          const input = dialog.querySelector(
            `[data-wording="template-${CSS.escape(id)}"]`,
          );
          if (input) input.value = fieldText(text);
        }
        dialog
          .querySelectorAll(`[data-date-group="${group}"]`)
          .forEach((input) => {
            if (input !== event.target) input.value = event.target.value;
          });
        renderWording();
        save();
        error("");
      } catch (e) {
        error(e.message);
      }
      return;
    }
    const key = event.target.dataset.wording;
    if (!key || dialog.dataset.view !== "personalize") return;
    try {
      ensureSession();
      editVersion++;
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
    if (committing) return;
    if (!steps.final) {
      try {
        steps.advance();
      } catch (e) {
        error(e.message);
      }
      return;
    }
    if (cartConfirmed || event.submitter !== $("[data-quick-add]")) return;
    committing = true;
    const button = $("[data-quick-add]");
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    const submitted = active;
    try {
      save(true);
      const version = editVersion;
      const updating = Boolean(submitted.cartRevision);
      await store.add(submitted);
      if (scope.disposed) return;
      window.dispatchEvent(
        new CustomEvent("vizha:cart-change", {
          detail: {
            committed: true,
            message: updating
              ? "Your invitation has been updated."
              : "Your invitation has been added to the cart.",
          },
        }),
      );
      for (const [key, draft] of drafts)
        if (
          draft.id === submitted.id &&
          draft !== submitted &&
          draft !== active
        )
          drafts.delete(key);
      if (
        active !== submitted ||
        !dialog.open ||
        button !== $("[data-quick-add]")
      )
        return;
      if (editVersion !== version) {
        resetCartConfirmation(true);
        return;
      }
      confirmCart(updating);
    } catch (e) {
      if (!scope.disposed && dialog.open && button === $("[data-quick-add]"))
        error(e.message);
    } finally {
      committing = false;
      if (!scope.disposed) {
        button.disabled = false;
        button.setAttribute("aria-busy", "false");
        if (cartConfirmed && dialog.open && button.isConnected)
          button.focus({ preventScroll: true });
      }
    }
  });
  scope.listen(dialog, "click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    try {
      if (button.hasAttribute("data-step-index")) {
        steps.navigate(Number(button.dataset.stepIndex));
        return;
      }
      if (button.hasAttribute("data-quick-back")) {
        if (steps.index) {
          steps.navigate(steps.index - 1);
          return;
        }
        save();
        previewItem = active;
        onBack(product, active.language);
      }
      if (button.hasAttribute("data-advanced")) {
        const request = openRequest;
        await store.ready;
        if (
          scope.disposed ||
          request !== openRequest ||
          !dialog.open ||
          !button.isConnected
        )
          return;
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
    if (dialog.dataset.view !== "personalize") return;
    // A text input must not implicitly submit the form or add an item to the cart.
    if (
      event.key === "Enter" &&
      !event.isComposing &&
      event.target.matches("input[data-wording]")
    ) {
      event.preventDefault();
      return;
    }
    if (event.key !== "Tab") return;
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
