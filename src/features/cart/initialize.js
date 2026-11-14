import { initialize as initializeStorefront } from "../storefront/initialize";
import {
  browserInvitationStore,
  wording,
  CART_PREFIX,
} from "../personalization/storage";
import { fitInvitationWording } from "../personalization/fit-wording";
import { checkoutConfig, quote, findCoupon, deliveryFor } from "./checkout";
import { checkoutCountries } from "./checkout-options";
import catalogue from "../../../public/assets/catalogue.json";
import { initializeCheckoutDetails } from "./checkout-details-dialog";
import { notify, dismissNotification } from "@/lib/notifications";
import { initializeReviewEmailTest } from "./review-email-test";
import { initializeRazorpay } from "./razorpay-checkout";

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(paise / 100);
const paymentLabels = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net banking",
  wallet: "Wallet",
};

export function initialize(scope) {
  const services = initializeStorefront(scope);
  const core = services.VizhaStudio;
  const store = browserInvitationStore(core.validate);
  const $ = (selector) => scope.querySelector(selector);
  const products = catalogue.products.map((p) => ({
    ...p,
    image: "/" + p.image.replace(/^\/+/, ""),
  }));
  const find = (id) => products.find((p) => p.id === Number(id));
  const states = services.InvitationLocale.states;
  let items = [];
  let coupon = null;
  let totals = null;
  let delivery = deliveryFor([]);
  let sendingReviewEmail = false;
  const payments = initializeRazorpay(scope);
  const reviewEmail = initializeReviewEmailTest(scope, {
    setBusy: (value) => {
      sendingReviewEmail = value;
      const button = $(".cart-review");
      if (button) button.disabled = value || !totals || !items.length;
    },
  });
  const status = (message) => {
    $("#cart-status").textContent = message;
  };
  const invalidateReview = () => {
    payments.invalidate();
    $("#cart-reviewed").hidden = true;
    $("#cart-review-status").textContent = "";
  };

  const contactEditor = initializeCheckoutDetails(scope, {
    states,
    getDelivery: () => delivery,
    canEdit: () => items.length > 0,
    paymentLabels,
    onSave: () => {
      invalidateReview();
      status("Your details have been saved.");
    },
  });

  function renderDelivery() {
    $("#cart-digital-delivery-row").hidden = !delivery.hasDigital;
    $("#cart-shipping-row").hidden = !delivery.requiresShipping;
    $("#cart-shipping-note").hidden = !delivery.requiresShipping;
    $("#cart-total-label").textContent = delivery.requiresShipping
      ? "Estimated total"
      : "Total";
    $("#cart-delivery-title").textContent = delivery.requiresShipping
      ? delivery.hasDigital
        ? "Digital & printed delivery"
        : "Printed card delivery"
      : "Digital delivery";
    $("#cart-delivery-badge").textContent = delivery.requiresShipping
      ? "Shipping calculated at checkout"
      : "Included";
    $("#cart-delivery-description").textContent = delivery.requiresShipping
      ? `${delivery.hasDigital ? "Digital delivery is included. " : ""}Add an address for your printed cards. Shipping will be added at checkout.`
      : "Digital invitation delivery needs no shipping address. Test payments do not start live delivery.";
    contactEditor.refresh();
  }

  function summarize() {
    delivery = deliveryFor(items.map((item) => find(item.design)));
    totals = delivery.unknown
      ? null
      : quote(
          items.map((item) => find(item.design).price),
          coupon,
        );
    for (const key of ["subtotal", "discount", "tax", "total"])
      $(`#cart-${key}`).textContent = totals
        ? `${key === "discount" ? "−" : ""}${money(totals[key])}`
        : "—";
    $("#cart-tax-label").textContent = `GST (${checkoutConfig.gstPercent}%)`;
    $("#cart-discount-row").hidden = !coupon;
    $(".cart-review").disabled = sendingReviewEmail || !totals || !items.length;
    renderDelivery();
    if (delivery.unknown)
      status(
        "Delivery details are unavailable for a design in your cart. Please try again later.",
      );
    if (delivery.unknown) notify($("#cart-status").textContent);
    invalidateReview();
  }

  function itemMarkup(item) {
    const p = find(item.design);
    if (!p) return "";
    const art =
      item.origin === "studio"
        ? core.markup(
            [item.document, ...(item.document.pages || [])].sort(
              (a, b) => a.pageOrder - b.pageOrder,
            )[0],
          )
        : core.template(
            p,
            item.language,
            wording(
              services.InvitationPreview.content(p, item.language),
              item.basic,
            ),
          );
    return `<li class="cart-item" data-cart-item="${esc(item.id)}"><div class="cart-art" aria-hidden="true">${art}</div><div class="cart-item-copy"><h3>${esc(p.name)}</h3><p>${esc(services.InvitationLocale.labels[item.language])}${p.pageCount ? ` · ${p.pageCount} pages` : ""} · ${item.origin === "basic" ? "Quick personalization" : "Studio personalization"}</p><strong>${money(Math.round(p.price * 100))}</strong></div><div class="cart-item-actions"><button type="button" class="button cart-item-edit" title="Edit invitation" data-cart-edit="${esc(item.id)}" aria-label="Edit ${esc(p.name)} again"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#i-edit"/></svg></button><button type="button" class="text-link cart-item-remove" title="Remove invitation" data-cart-remove="${esc(item.id)}" aria-label="Remove ${esc(p.name)} from cart"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg></button></div></li>`;
  }

  function render(message = "") {
    status(message);
    try {
      // The bundled catalogue is authoritative, not a fallible network lookup.
      // Deleted designs must not leave orphan rows blocking valid purchases.
      items = store.list().filter((item) => {
        if (find(item.design)) return true;
        store.remove(item.id);
        return false;
      });
      $("#cart-layout").hidden = !items.length;
      $("#cart-load-state").hidden = Boolean(items.length);
      $("#cart-items").innerHTML = items.map(itemMarkup).join("");
      $("#cart-item-count").textContent =
        `${items.length} ${items.length === 1 ? "design" : "designs"}`;
      if (!items.length) {
        coupon = null;
        $("#cart-coupon").value = "";
        $("#cart-coupon-status").textContent = "";
        $("#cart-load-state").innerHTML =
          `<section class="cart-empty"><svg aria-hidden="true"><use href="#i-bag"/></svg><h2>Make something yours.</h2><p>Choose an invitation, add your words, and find it here.</p><a href="/e-invitations/" class="button button-primary">Explore invitations <span aria-hidden="true">→</span></a></section>`;
      }
      summarize();
      const fit = () =>
        $("#cart-items")
          .querySelectorAll(".live-invitation")
          .forEach(fitInvitationWording);
      fit();
      document.fonts.ready.then(() => {
        if (!scope.disposed) fit();
      });
    } catch (error) {
      totals = null;
      notify(error.message);
      $("#cart-layout").hidden = true;
      $("#cart-load-state").hidden = false;
      $("#cart-load-state").innerHTML =
        `<section class="cart-empty"><h2>Your cart couldn’t load</h2><p>${esc(error.message)}</p><button type="button" class="button button-outline" data-cart-retry>Try again</button></section>`;
    }
  }

  scope.listen($("#main"), "click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    try {
      if (button.dataset.cartEdit) {
        const item = store.item(button.dataset.cartEdit);
        if (!item) {
          render("This invitation was removed in another tab.");
          return;
        }
        const product = find(item.design);
        if (!product) {
          render("This design is unavailable.");
          notify("This design is unavailable.");
          return;
        }
        store.saveWorking(item);
        if (item.origin === "basic")
          services.VizhaPersonalization.open(product, item.language, item);
        else
          scope.navigate(
            `/studio/?design=${item.design}&language=${item.language}&edit=${item.id}`,
          );
      }
      if (button.dataset.cartRemove) {
        const index = items.findIndex(
          (item) => item.id === button.dataset.cartRemove,
        );
        store.remove(button.dataset.cartRemove);
        render("Invitation removed from your cart.");
        const controls = scope.querySelectorAll("[data-cart-edit]");
        (
          controls[Math.min(index, controls.length - 1)] || $(".cart-empty a")
        )?.focus();
      }
      if (button.hasAttribute("data-cart-retry")) render();
      if (button.id === "cart-remove-coupon") {
        coupon = null;
        $("#cart-coupon").value = "";
        $("#cart-coupon-status").textContent = "Coupon removed.";
        summarize();
        $("#cart-coupon").focus();
      }
    } catch (error) {
      status(error.message);
      notify(error.message);
    }
  });

  scope.listen($("#cart-coupon-form"), "submit", (event) => {
    event.preventDefault();
    try {
      const next = findCoupon($("#cart-coupon").value);
      coupon = next;
      summarize();
      $("#cart-coupon").removeAttribute("aria-invalid");
      $("#cart-coupon-status").textContent = `${coupon.code} applied.`;
      dismissNotification("coupon");
    } catch (error) {
      $("#cart-coupon").setAttribute("aria-invalid", "true");
      $("#cart-coupon-status").textContent = error.message;
      notify(error.message, "error", "coupon");
    }
  });

  scope.listen($("#cart-coupon"), "input", () => {
    $("#cart-coupon").removeAttribute("aria-invalid");
    $("#cart-coupon-status").textContent = "";
    dismissNotification("coupon");
  });

  scope.listen($(".cart-payment-options"), "change", () => {
    invalidateReview();
    try {
      contactEditor.savePayment();
    } catch {
      $("#cart-review-status").textContent =
        "Your payment preference couldn’t be saved in this tab.";
      notify($("#cart-review-status").textContent);
    }
  });

  scope.listen($(".cart-review"), "click", async () => {
    if (reviewEmail.pending) return;
    // Refresh the quote in case another tab changed the cart since the last paint.
    render();
    if (!items.length || !totals) return;
    const saved = contactEditor.saved();
    if (!saved || Object.keys(saved.errors).length) {
      contactEditor.open($(".cart-review"), Boolean(saved));
      return;
    }
    const { details } = saved;
    const payment = $('input[name="payment"]:checked').value;
    const countryLabel = checkoutCountries.find(
      (entry) => entry.code === details.country,
    )?.label;
    $("#cart-reviewed-details").textContent =
      `${paymentLabels[payment]} selected · ${money(totals.total)} including GST${delivery.requiresShipping ? ", excluding shipping" : ""}. ${[details.state, countryLabel].filter(Boolean).join(", ")}.`;
    $("#cart-reviewed").hidden = false;
    payments.review({
      items,
      details,
      coupon: coupon?.code || null,
      expectedTotal: totals.total,
      method: payment,
    });
    $("#cart-review-status").textContent =
      "Order reviewed. Continue to secure test payment when ready.";
    await payments.ready;
    if (!payments.enabled)
      await reviewEmail.send(structuredClone(items), details);
  });
  scope.listen(window, "vizha:cart-change", (event) =>
    render(event.detail?.message || "Your cart has been updated."),
  );
  scope.listen(window, "storage", (event) => {
    if (!event.key || event.key.startsWith(CART_PREFIX))
      render("Cart updated in another tab.");
  });
  scope.listen(window, "pageshow", (event) => {
    if (event.persisted) render();
  });
  render();
}
