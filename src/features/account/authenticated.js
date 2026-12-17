import { requestJSON } from "../../lib/browser/http.js";
import { responsiveImageAttributes } from "../../lib/responsive-image.js";
import { assetURL } from "../storefront/catalogue-client";
import { notify } from "@/lib/notifications";
import { clearAccountCart } from "../personalization/account-cart";
import { publishSessionChange } from "@/lib/browser/session-sync";
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (amount, currency) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(
    amount / 100,
  );
export function initializeAccountData(scope) {
  const container = scope.querySelector("#account-orders"),
    more = scope.querySelector("#account-orders-more");
  const icon = (name) =>
    `<svg aria-hidden="true"><use href="#account-${name}" /></svg>`;
  const recent = scope.querySelector("#recent-order");
  const skeleton = recent.innerHTML;
  let products = [];
  function showThumbnail() {
    const frame = recent.querySelector("[data-recent-product]");
    if (!frame) return;
    const product = products.find(
      (item) => item.id === Number(frame.dataset.recentProduct),
    );
    if (!product) return;
    frame.innerHTML = `<img ${responsiveImageAttributes(assetURL(product.image), 600, 900, "72px")} alt="" width="72" height="108">`;
  }
  scope.listen(
    recent,
    "error",
    (event) => {
      if (event.target instanceof HTMLImageElement)
        event.target.parentElement.innerHTML = icon("receipt");
    },
    true,
  );
  function showRecent(order, date, canInvoice) {
    const status =
      order.status === "created"
        ? "Awaiting payment"
        : order.status.charAt(0).toUpperCase() + order.status.slice(1);
    recent.innerHTML = `<div class="recent-row">
      <div class="recent-thumbnail" data-recent-product="${escape(order.items[0]?.productId)}">${icon("receipt")}</div>
      <div class="recent-info">
        <h3>${escape(order.orderId)}</h3>
        <p>${escape(status)} · ${escape(date)}${order.mode === "test" ? " · Test" : ""}</p>
      </div>
      <div class="recent-actions">
        ${canInvoice ? `<a class="recent-download" download href="/downloads/invoices/${encodeURIComponent(order.id)}/" aria-label="Download PDF invoice" title="Download PDF invoice">${icon("download")} Download invoice</a>` : ""}
        <a class="recent-view" href="#orders" aria-label="View recent order">View</a>
      </div>
    </div>`;
    showThumbnail();
  }
  scope.listen(recent, "click", (event) => {
    if (event.target.closest("[data-order-retry]")) void load();
    if (event.target.closest(".recent-view")) {
      const details = container.querySelector("details");
      if (details) details.open = true;
    }
  });
  let page = 1,
    loading = false;
  async function load() {
    if (loading) return;
    loading = true;
    more.disabled = true;
    const first = page === 1;
    if (first) {
      recent.setAttribute("aria-busy", "true");
      recent.innerHTML = skeleton;
    }
    try {
      const result = await requestJSON(
        scope,
        `/api/orders/?page=${page}`,
        {},
        { message: "Your orders could not be loaded." },
      );
      if (scope.disposed) return;
      if (page === 1) container.replaceChildren();
      if (!result.orders.length && first) {
        recent.innerHTML = `<div class="recent-empty"><p>No orders yet</p><a class="dashboard-link" href="/e-invitations/">Explore invitations ${icon("arrow")}</a></div>`;
        container.innerHTML = `<div class="account-empty"><img class="account-empty-art" ${responsiveImageAttributes("/assets/catalogue-lotus.png", 1536, 1024, "150px")} width="150" height="105" loading="lazy" decoding="async" alt=""><h3>Your first celebration awaits.</h3><p>When you place an order, your invitations, payment details and PDF invoice will be right here.</p><a class="button button-primary" href="/e-invitations/">Find your invitation</a></div>`;
      }
      for (const order of result.orders) {
        const card = document.createElement("article");
        card.className = "account-order-card";
        const date = new Date(order.createdAt).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric",
          timeZone: "Asia/Kolkata",
        });
        const refundable = order.payments.reduce(
          (sum, payment) => sum + (payment.refundedAmount || 0),
          0,
        );
        const canInvoice = ["paid", "refunded"].includes(order.status);
        if (first && order === result.orders[0])
          showRecent(order, date, canInvoice);
        const name =
          order.items.map((item) => item.name).join(", ") || "Invitation order";
        card.innerHTML = `<div class="account-order-top"><time datetime="${escape(order.createdAt)}">${escape(date)}</time><span class="order-status" data-status="${escape(order.status)}">${escape(order.status === "created" ? "Awaiting payment" : order.status)}</span></div><div class="account-order-body"><div class="order-art">${icon("receipt")}</div><div class="account-order-description"><h3>${escape(name)}</h3><p>${order.items.length} invitation${order.items.length === 1 ? "" : "s"}${order.mode === "test" ? " · Test order" : ""}</p><details><summary>Payment details</summary><dl><dt>Order ID</dt><dd>${escape(order.orderId)}</dd>${order.payments.map((payment) => `<dt>Payment ID</dt><dd>${escape(payment.paymentId)}</dd><dt>Payment method</dt><dd>${escape(!payment.method || payment.method === "unknown" ? "Not provided" : payment.method.toUpperCase())}</dd>`).join("")}${refundable ? `<dt>Refunded</dt><dd>${escape(money(refundable, order.currency))}</dd>` : ""}</dl></details></div><div class="order-amount"><strong>${escape(money(order.amount, order.currency))}</strong><p>Including tax</p></div></div><div class="account-order-bottom"><span>${order.mode === "test" ? "Test payment · No money charged" : "Thank you for celebrating with us."}</span>${canInvoice ? `<a class="button button-outline" href="/downloads/invoices/${encodeURIComponent(order.id)}/" download aria-label="Download PDF invoice for ${escape(name)}">${icon("download")} Invoice PDF</a>` : '<span class="invoice-unavailable">Invoice available after payment</span>'}</div>`;
        container.append(card);
      }
      more.hidden = !result.hasMore;
      more.textContent = "Load more orders";
      page++;
    } catch (error) {
      if (!scope.disposed && error.status === 401) {
        scope.navigate("/login/?next=/account/");
        return;
      }
      if (!scope.disposed) {
        notify(error.message, "error", "account-orders");
        more.hidden = false;
        more.textContent = "Try again";
        if (page === 1) {
          recent.innerHTML = `<div class="recent-empty"><p>Couldn’t load your order.</p><button type="button" class="dashboard-link" data-order-retry>Try again</button></div>`;
          container.textContent =
            "Your purchase history is temporarily unavailable.";
        }
      }
    } finally {
      loading = false;
      if (!scope.disposed) {
        more.disabled = false;
        if (first) recent.setAttribute("aria-busy", "false");
      }
    }
  }
  scope.listen(more, "click", load);
  scope.querySelectorAll("[data-account-logout]").forEach((button) =>
    scope.listen(button, "click", async () => {
      button.disabled = true;
      button.textContent = "Signing out…";
      try {
        await requestJSON(
          scope,
          "/api/auth/sign-out/",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          },
          { message: "Sign-out could not be completed. Please try again." },
        );
        clearAccountCart();
        publishSessionChange();
        if (!scope.disposed)
          window.location.replace(new URL("/login/", location.origin).href);
      } catch (error) {
        if (!scope.disposed) {
          notify(error.message);
          button.disabled = false;
          button.textContent = "Sign out";
        }
      }
    }),
  );
  void load();
  return (catalogue) => {
    products = catalogue;
    showThumbnail();
  };
}
