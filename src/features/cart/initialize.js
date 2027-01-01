import { initialize as initializeStorefront } from "../storefront/initialize";
import { wording } from "../personalization/storage";
import { fitInvitationWording } from "../personalization/fit-wording";
import {
  checkoutConfig,
  money,
  quote,
  findCoupon,
  deliveryFor,
  validateCheckout,
} from "./checkout";
import { checkoutStates } from "./checkout-options";
import { assetURL } from "../storefront/catalogue-client";
import { notify, dismissNotification } from "@/lib/notifications";
import { initializeRazorpay } from "./razorpay-checkout";
import { initializeCartPreview } from "./invitation-preview";

const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export async function initialize(scope) {
  const services = await initializeStorefront(scope);
  if (scope.disposed) return;
  const core = services.VizhaStudio;
  const store = services.cart;
  const $ = (selector) => scope.querySelector(selector);
  let productIndex = new Map();
  const find = (id) => productIndex.get(Number(id));
  let items = [];
  let coupon = null;
  let totals = null;
  let checkoutDetails = null;
  const receipt = $("#payment-receipt");
  const payments = initializeRazorpay(scope, {
    prepare: preparePayment,
    onPriceChange: renderTotals,
    async onPaid(result) {
      if (scope.disposed) return;
      showReceipt(result);
      if (!(await render()))
        throw new Error("The updated cart could not load.");
    },
  });
  const invitationPreview = initializeCartPreview(scope, {
    store,
    core,
    preview: services.InvitationPreview,
    labels: services.InvitationLocale.labels,
  });
  const status = (message) => {
    $("#cart-status").textContent = message;
  };

  function showReceipt({
    receipt: saved,
    amount,
    orderId,
    mode,
    refundedAmount,
  }) {
    $("#receipt-reference").textContent = orderId;
    $("#receipt-test").hidden = $("#receipt-notice").hidden = mode !== "test";
    $("#receipt-amount").hidden = !Number.isSafeInteger(amount);
    if (Number.isSafeInteger(amount))
      $("#receipt-amount dd").textContent = money(amount);
    $("#receipt-download").hidden = !saved;
    if (saved) {
      const id = encodeURIComponent(saved.id);
      $("#receipt-download").href = `/downloads/invoices/${id}/`;
      $("#receipt-order").href = `/account/?order=${id}#orders`;
      const date = new Date(saved.paidAt).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      });
      $("#receipt-summary").textContent =
        `${saved.itemCount} invitation${saved.itemCount === 1 ? "" : "s"} · ${date} IST`;
    } else {
      $("#receipt-order").href = "/account/#orders";
      $("#receipt-summary").textContent =
        "Your order is saved in order history.";
    }
    if (refundedAmount)
      $("#receipt-summary").textContent +=
        " · " + money(refundedAmount) + " refunded";
    $(".cart-page-heading").hidden = true;
    receipt.hidden = false;
    $("#receipt-title").focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderDelivery(delivery) {
    $("#cart-digital-delivery-row").hidden = !delivery.hasDigital;
    $("#cart-shipping-row").hidden = !delivery.requiresShipping;
    $("#cart-shipping-note").hidden = !delivery.requiresShipping;
    $("#cart-total-label").textContent = delivery.requiresShipping
      ? "Estimated total including GST"
      : "Total including GST";

    const { details, errors } = validateCheckout(store.checkoutContact || {}, {
      states: checkoutStates,
    });
    const digital =
      delivery.hasDigital && !delivery.requiresShipping && !delivery.unknown;
    checkoutDetails = digital && !Object.keys(errors).length ? details : null;
    $("#cart-delivery-note").hidden = !checkoutDetails;
    $("#cart-delivery-note p").firstChild.textContent = items.some(
      (item) => item.origin === "video",
    )
      ? "Only approved test accounts receive videos by email."
      : "Test checkout saves this order without sending invitations.";
    $("#cart-delivery-email").textContent = checkoutDetails?.email || "";
    $("#cart-profile-required").hidden = !digital || Boolean(checkoutDetails);
  }

  function renderTotals(amounts) {
    for (const key of ["subtotal", "discount", "tax", "total"])
      $(`#cart-${key}`).textContent = amounts
        ? `${key === "discount" ? "−" : ""}${money(amounts[key])}`
        : "—";
    $("#cart-discount-row").hidden = !coupon && !amounts?.discount;
  }

  function summarize() {
    const delivery = deliveryFor(items.map((item) => find(item.design)));
    totals = delivery.unknown
      ? null
      : quote(
          items.map((item) => find(item.design).price),
          coupon,
        );
    renderTotals(totals);
    $("#cart-tax-label").textContent = `GST (${checkoutConfig.gstPercent}%)`;
    renderDelivery(delivery);
    if (delivery.unknown)
      status(
        "Delivery details are unavailable for a design in your cart. Please try again later.",
      );
    if (delivery.unknown) notify($("#cart-status").textContent);
    if (items.some((item) => !find(item.design)?.available)) {
      totals = null;
      status(
        "A design in your cart is unavailable for purchase. Your personalization is still saved.",
      );
    }
    if (delivery.requiresShipping)
      status("Checkout is currently available for digital invitations only.");
    payments.setTotal(checkoutDetails ? totals?.total : null);
  }

  function itemMarkup(item) {
    const p = find(item.design);
    if (!p)
      return `<li class="cart-item" data-cart-item="${esc(item.id)}"><p>This design is unavailable. Your personalization is still saved.</p><button type="button" data-cart-remove="${esc(item.id)}">Remove invitation</button></li>`;
    if (item.origin === "video" && p.format === "video-invitation")
      return `<li class="cart-item cart-video-item" data-cart-item="${esc(item.id)}">
        <div class="cart-art">
          <div class="cart-artwork cart-video-artwork" aria-hidden="true" inert>
            <img class="cart-video-poster" src="${esc(assetURL(p.image))}" alt="" width="360" height="640" loading="lazy">
          </div>
          <a class="cart-preview-trigger" href="/video-invitations/${esc(item.videoId)}/preview/" aria-label="Watch the ${esc(p.name)} video preview">
            <span class="cart-preview-badge"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.8c0-.8.9-1.3 1.6-.9l9.1 5.3c.7.4.7 1.3 0 1.7l-9.1 5.3c-.7.4-1.6-.1-1.6-.9z"/></svg><span>Watch preview</span></span>
          </a>
        </div>
        <div class="cart-item-copy">
          <h3>${esc(p.name)}</h3>
          <p>Personalised video · 1080p · ${esc(services.InvitationLocale.labels[item.language] || item.language)}</p>
          <strong>${money(Math.round(p.price * 100))}</strong>
        </div>
        <div class="cart-item-actions"><a class="button cart-item-edit" href="/video-invitations/?edit=${encodeURIComponent(item.videoId)}&cartItem=${encodeURIComponent(item.id)}" title="Edit invitation" aria-label="Edit ${esc(p.name)} again"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m14 6 4 4M4 20l4-.8L19 8l-3-3L5 16z"/></svg></a><button type="button" class="text-link cart-item-remove" title="Remove invitation" data-cart-remove="${esc(item.id)}" aria-label="Remove ${esc(p.name)} from cart"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg></button></div>
      </li>`;
    const art = item.document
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
    return `<li class="cart-item" data-cart-item="${esc(item.id)}"><div class="cart-art"><div class="cart-artwork" aria-hidden="true" inert>${art}</div><button type="button" class="cart-preview-trigger" data-cart-preview="${esc(item.id)}" aria-label="Preview your personalised ${esc(p.name)} invitation" aria-haspopup="dialog" aria-controls="content-dialog"><span class="cart-preview-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-eye"/></svg><span>Preview</span></span></button></div><div class="cart-item-copy"><h3>${esc(p.name)}</h3>${p.code ? `<p class="cart-invitation-code">Invitation code: <span>${esc(p.code)}</span></p>` : ""}<p>${esc(services.InvitationLocale.labels[item.language])}${p.pageCount ? ` · ${p.pageCount} pages` : ""} · ${item.origin === "basic" ? "Quick personalization" : "Studio personalization"}</p><strong>${money(Math.round(p.price * 100))}</strong></div><div class="cart-item-actions"><button type="button" class="button cart-item-edit" title="Edit invitation" data-cart-edit="${esc(item.id)}" aria-label="Edit ${esc(p.name)} again"><svg aria-hidden="true" viewBox="0 0 24 24"><use href="#i-edit"/></svg></button><button type="button" class="text-link cart-item-remove" title="Remove invitation" data-cart-remove="${esc(item.id)}" aria-label="Remove ${esc(p.name)} from cart"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/></svg></button></div></li>`;
  }

  let renderVersion = 0;
  async function render(message = "", reload = true) {
    const version = ++renderVersion;
    status(message);
    try {
      if (reload) await store.refresh();
      if (scope.disposed || version !== renderVersion) return false;
      productIndex = new Map(
        store.products.map((p) => [p.id, { ...p, image: assetURL(p.image) }]),
      );
      items = store.list();
      $("#cart-layout").hidden = !items.length;
      $("#cart-load-state").hidden = Boolean(items.length) || !receipt.hidden;
      $("#cart-items").innerHTML = items.map(itemMarkup).join("");
      $("#cart-item-count").textContent =
        `${items.length} ${items.length === 1 ? "design" : "designs"}`;
      if (!items.length) {
        coupon = null;
        $("#cart-coupon").value = "";
        $("#cart-coupon-status").textContent = "";
        if (receipt.hidden)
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
      return true;
    } catch (error) {
      if (scope.disposed || version !== renderVersion) return false;
      totals = null;
      checkoutDetails = null;
      $("#cart-delivery-email").textContent = "";
      // The sign-in action already explains an unauthenticated cart.
      if (
        error.status !== 401 ||
        !matchMedia(
          "(max-width: 767px), (max-width: 960px) and (max-height: 500px)",
        ).matches
      )
        notify(error.message);
      $("#cart-layout").hidden = true;
      $("#cart-load-state").hidden = false;
      $("#cart-load-state").innerHTML = [401, 403].includes(error.status)
        ? `<section class="cart-empty"><h2>Sign in to see your cart</h2><p>Your invitations are saved to your account.</p><a class="button button-primary" href="/login/?next=/cart/">Continue to sign in</a></section>`
        : `<section class="cart-empty"><h2>Your cart couldn’t load</h2><p>${esc(error.message)}</p><button type="button" class="button button-outline" data-cart-retry>Try again</button></section>`;
      return false;
    } finally {
      if (!scope.disposed && version === renderVersion) {
        const layout = $("#cart-layout");
        layout.removeAttribute("data-cart-loading");
        layout.inert = false;
        layout.setAttribute("aria-busy", "false");
      }
    }
  }

  scope.listen($("#main"), "click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    try {
      if (button.dataset.cartPreview) {
        invitationPreview.open(button.dataset.cartPreview, button);
        return;
      }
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
        button.disabled = true;
        button.setAttribute("aria-busy", "true");
        try {
          await store.remove(button.dataset.cartRemove);
        } finally {
          if (button.isConnected) {
            button.disabled = false;
            button.setAttribute("aria-busy", "false");
          }
        }
        await render("Invitation removed from your cart.", false);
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

  async function preparePayment() {
    if (!(await render()) || scope.disposed || !items.length || !totals)
      return null;
    if (!checkoutDetails) return null;
    return {
      items,
      details: checkoutDetails,
      coupon: coupon?.code || null,
      expectedTotal: totals.total,
    };
  }
  scope.listen(window, "vizha:cart-change", (event) =>
    render(
      event.detail?.message || "Your cart has been updated.",
      !event.detail?.committed,
    ),
  );
  scope.listen(window, "vizha:cart-loaded", () => render("", false));
  scope.listen(window, "pageshow", (event) => {
    if (event.persisted) render();
  });
  await render("", false);
}
