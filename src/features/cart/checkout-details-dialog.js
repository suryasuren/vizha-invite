import { checkoutTextFields, validateCheckout } from "./checkout";
import { checkoutCountries } from "./checkout-options";
import {
  notify,
  notifyValidation,
  dismissNotification,
} from "@/lib/notifications";

const contactKey = "vizha-checkout-contact-v1";
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export function initializeCheckoutDetails(
  scope,
  { states, getDelivery, canEdit, paymentLabels, onSave },
) {
  const $ = (selector) => scope.querySelector(selector);
  const dialog = $("#cart-details-dialog");
  const form = $("#cart-contact-form");
  const error = $("#cart-details-error");
  const defaults = Object.fromEntries(
    checkoutTextFields.map((key) => [key, key === "country" ? "IN" : ""]),
  );
  let seed = { ...defaults, whatsappUpdates: false, invoiceRequested: false };
  let committed = null;
  let opener = null;
  let saving = false;
  let saveTimer;
  function setSaving(value) {
    saving = value;
    const button = $("#cart-save-details");
    button.disabled = value;
    button.setAttribute("aria-busy", String(value));
    button.querySelector("[data-save-label]").textContent = value
      ? "Saving…"
      : "Save details";
    button.querySelector("[data-save-arrow]").hidden = value;
    button.querySelector(".cart-save-spinner").hidden = !value;
    $(".cart-details-dialog-body").disabled = value;
    for (const control of dialog.querySelectorAll("[data-close-details]"))
      control.disabled = value;
    $("#cart-details-save-status").textContent = value
      ? "Saving your details…"
      : "";
  }
  const payment = () => $('input[name="payment"]:checked').value;
  const validate = (values) =>
    validateCheckout(values, {
      states,
      requiresShipping: getDelivery().requiresShipping,
    });

  $("#cart-state").innerHTML =
    '<option value="">Select your state</option>' +
    states
      .map((state) => `<option value="${esc(state)}">${esc(state)}</option>`)
      .join("");
  try {
    const saved = JSON.parse(sessionStorage.getItem(contactKey));
    for (const key of checkoutTextFields)
      if (typeof saved?.[key] === "string") seed[key] = saved[key];
    for (const key of ["whatsappUpdates", "invoiceRequested"])
      seed[key] = saved?.[key] === true;
    if (paymentLabels[saved?.payment])
      $(`input[name="payment"][value="${saved.payment}"]`).checked = true;
    // Adopt complete details from the earlier inline form; keep partial entries as a draft.
    if (!Object.keys(validate(seed).errors).length) committed = { ...seed };
  } catch {
    // Storage remains optional until a save is requested; never show a false success.
  }

  function values() {
    return {
      ...Object.fromEntries(
        checkoutTextFields.map((key) => [key, $(`#cart-${key}`).value]),
      ),
      whatsappUpdates: $("#cart-whatsappUpdates").checked,
      invoiceRequested: $("#cart-invoiceRequested").checked,
    };
  }

  function writeFields(value) {
    for (const key of checkoutTextFields)
      $(`#cart-${key}`).value = value[key] ?? defaults[key];
    $("#cart-whatsappUpdates").checked = value.whatsappUpdates === true;
    $("#cart-invoiceRequested").checked = value.invoiceRequested === true;
  }

  function clearErrors() {
    dismissNotification("checkout-details");
    error.textContent = "";
    for (const key of checkoutTextFields) {
      $(`#cart-${key}`).removeAttribute("aria-invalid");
      $(`#cart-${key}-error`).textContent = "";
    }
  }

  function syncFields() {
    const india = $("#cart-country").value === "IN";
    $("#cart-state-field").hidden = !india;
    $("#cart-state").disabled = !india;
    $("#cart-region-field").hidden = india;
    $("#cart-region").disabled = india;
    const invoice = $("#cart-invoiceRequested").checked;
    $("#cart-invoiceRequested").setAttribute("aria-expanded", String(invoice));
    $("#cart-invoice-fields").hidden = !invoice;
    $("#cart-invoice-fields").disabled = !invoice;
    $("#cart-shipping-fields").hidden = !getDelivery().requiresShipping;
    $("#cart-shipping-fields").disabled = !getDelivery().requiresShipping;
    for (const key of checkoutTextFields) {
      if ($(`#cart-${key}`).matches(":disabled")) {
        $(`#cart-${key}`).removeAttribute("aria-invalid");
        $(`#cart-${key}-error`).textContent = "";
      }
    }
  }

  function renderSummary() {
    $("#cart-contact-empty").hidden = Boolean(committed);
    $("#cart-contact-summary").hidden = !committed;
    $("#cart-edit-details-label").textContent = committed
      ? "Edit details"
      : "Add details";
    if (!committed) return;
    const { details } = validate(committed);
    const country =
      checkoutCountries.find((entry) => entry.code === details.country)
        ?.label || details.country;
    const row = (label, value, wide = false) =>
      `<div${wide ? ' class="cart-saved-wide"' : ""}><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
    $("#cart-contact-summary").innerHTML =
      `<p class="cart-saved-name">${esc(details.name)}</p><dl class="cart-saved-details">${row("Email", details.email)}${row("WhatsApp mobile", details.phone)}${row("Location", [details.state, country].filter(Boolean).join(", "))}${row("Order updates", details.whatsappUpdates ? "Email and WhatsApp" : "Email only")}${details.invoice ? row("GST invoice", `${details.invoice.company} · ${details.invoice.gstin}\n${details.invoice.billingAddress}`, true) : ""}${details.shipping ? row("Printed card delivery", `${details.shipping.address}, ${details.shipping.city}, ${details.shipping.postcode}`, true) : ""}</dl>`;
  }

  function open(trigger = $("#cart-edit-details"), showErrors = false) {
    if (!canEdit() || dialog.open) return;
    opener = trigger;
    writeFields(committed || seed);
    clearErrors();
    syncFields();
    dialog.showModal();
    document.body.classList.add("cart-details-open");
    $(".cart-details-dialog-body").scrollTop = 0;
    scope.motion.enter($("#cart-contact-form"), "checkout-details");
    $("#cart-name").focus({ preventScroll: true });
    if (showErrors) showValidation(validate(values()).errors);
  }

  function showValidation(errors) {
    for (const key of checkoutTextFields) {
      $(`#cart-${key}-error`).textContent = errors[key] || "";
      $(`#cart-${key}`).setAttribute(
        "aria-invalid",
        errors[key] ? "true" : "false",
      );
    }
    if (Object.keys(errors).length) {
      notifyValidation(errors, "checkout-details");
      $(`#cart-${Object.keys(errors)[0]}`).focus();
      return false;
    }
    return true;
  }

  function close(force = false) {
    if (dialog.open && (!saving || force === true)) {
      dialog.close();
      // Unlock scrolling with the close, rather than waiting for its queued event.
      document.body.classList.remove("cart-details-open");
    }
  }

  scope.listen($("#cart-edit-details"), "click", () => open());
  for (const button of dialog.querySelectorAll("[data-close-details]"))
    scope.listen(button, "click", close);
  scope.listen(dialog, "cancel", (event) => {
    event.preventDefault();
    close();
  });
  scope.listen(dialog, "click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      close();
  });
  scope.listen(dialog, "close", () => {
    if (dialog.open) return;
    scope.clearTimeout(saveTimer);
    setSaving(false);
    document.body.classList.remove("cart-details-open");
    scope.motion.cancel("checkout-details");
    writeFields(committed || seed);
    clearErrors();
    syncFields();
    if (!scope.disposed) {
      const focus = canEdit() ? opener : $(".cart-empty a");
      if (focus?.isConnected) focus.focus({ preventScroll: true });
    }
  });
  scope.onDispose(() => {
    document.body.classList.remove("cart-details-open");
    setSaving(false);
    if (dialog.open) dialog.close();
  });

  const onInput = (event) => {
    const field = event.target;
    syncFields();
    const errors = validate(values()).errors;
    if (checkoutTextFields.includes(field.name)) {
      // Keep an already-invalid field red until its value is valid.
      if (field.getAttribute("aria-invalid") === "true") {
        if (!errors[field.name]) field.removeAttribute("aria-invalid");
        $(`#cart-${field.name}-error`).textContent = errors[field.name] || "";
      }
    }
    error.textContent = "";
    if (!form.querySelector('[aria-invalid="true"]'))
      dismissNotification("checkout-details");
  };
  scope.listen(form, "input", onInput);
  scope.listen(form, "change", onInput);
  scope.listen(form, "submit", (event) => {
    event.preventDefault();
    if (saving || !dialog.open || !canEdit()) return;
    const next = values();
    const result = validate(next);
    if (!showValidation(result.errors)) return;
    next.name = result.details.name;
    next.email = result.details.email;
    next.phone = result.details.phone;
    if (result.details.invoice) next.gstin = result.details.invoice.gstin;
    dismissNotification("checkout-details");
    error.textContent = "";
    setSaving(true);
    // Keep feedback perceptible for this local save. A future service request
    // should own the same pending state until its response resolves.
    saveTimer = scope.setTimeout(() => {
      if (!dialog.open || !canEdit()) {
        setSaving(false);
        close();
        return;
      }
      setSaving(false);
      if (!showValidation(validate(next).errors)) return;
      try {
        sessionStorage.setItem(
          contactKey,
          JSON.stringify({ ...next, payment: payment(), detailsSaved: true }),
        );
      } catch {
        error.textContent =
          "Your details couldn’t be saved in this tab. Please try Save details again.";
        $("#cart-save-details").focus({ preventScroll: true });
        notify(error.textContent, "error", "checkout-details");
        return;
      }
      committed = { ...next };
      seed = { ...next };
      renderSummary();
      onSave();
      close();
    }, 500);
  });

  writeFields(committed || seed);
  syncFields();
  renderSummary();
  return {
    open,
    saved: () => (committed ? validate(committed) : null),
    refresh() {
      if (!canEdit()) close(true);
      syncFields();
      renderSummary();
    },
    savePayment() {
      sessionStorage.setItem(
        contactKey,
        JSON.stringify({
          ...(committed || seed),
          payment: payment(),
          detailsSaved: Boolean(committed),
        }),
      );
    },
  };
}
