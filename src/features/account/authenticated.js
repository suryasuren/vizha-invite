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
  const selectedOrder = new URLSearchParams(location.search).get("order");
  const skeleton = recent.innerHTML;
  let products = new Map();
  function showThumbnail(frame) {
    const product = products.get(Number(frame.dataset.orderProduct));
    if (!product?.image) return;
    const history = frame.classList.contains("order-art");
    const width = history ? 56 : 72;
    frame.innerHTML = `<img ${responsiveImageAttributes(assetURL(product.image), 600, 900, width + "px")} alt="" width="${width}" height="${width * 1.5}" ${history ? 'loading="lazy" decoding="async"' : ""}>`;
  }
  function thumbnailError(event) {
    if (
      event.target instanceof HTMLImageElement &&
      event.target.parentElement?.hasAttribute("data-order-product")
    )
      event.target.parentElement.innerHTML = icon("receipt");
  }
  scope.listen(recent, "error", thumbnailError, true);
  scope.listen(container, "error", thumbnailError, true);

  function showRecent(order, date, canInvoice, status) {
    recent.innerHTML = `<div class="recent-row">
      <div class="recent-thumbnail" data-order-product="${escape(order.items[0]?.productId)}">${icon("receipt")}</div>
      <div class="recent-info">
        <h3>${escape(order.orderId)}</h3>
        <p>${escape(status)} · ${escape(date)}${order.mode === "test" ? " · Test" : ""}</p>
      </div>
      <div class="recent-actions">
        ${canInvoice ? `<a class="recent-download" download href="/downloads/invoices/${encodeURIComponent(order.id)}/" aria-label="Download PDF invoice" title="Download PDF invoice">${icon("download")} Download invoice</a>` : ""}
        <a class="recent-view" href="#orders" aria-label="View recent order">View</a>
      </div>
    </div>`;
    showThumbnail(recent.querySelector("[data-order-product]"));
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
        const refunded = order.payments.reduce(
          (sum, payment) => sum + (payment.refundedAmount || 0),
          0,
        );
        const canInvoice = ["paid", "refunded"].includes(order.status);
        const status =
          refunded > 0 && refunded < order.amount
            ? "Partially refunded"
            : order.status === "created"
              ? "Awaiting payment"
              : order.status.charAt(0).toUpperCase() + order.status.slice(1);
        if (first && order === result.orders[0])
          showRecent(order, date, canInvoice, status);
        const count = order.items.length;
        const name = order.items[0]?.name || "Invitation order";
        const names = order.items.map((item) => item.name).join(", ") || name;
        const field = (label, value) =>
          `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`;
        card.innerHTML = `
          <details>
            <summary class="account-order-body">
              <span class="order-art" data-order-product="${escape(order.items[0]?.productId)}">${icon("receipt")}</span>
              <span class="account-order-description">
                <strong title="${escape(names)}">${escape(name)}${count > 1 ? ` +${count - 1} more` : ""}</strong>
                <span><time datetime="${escape(order.createdAt)}">${escape(date)}</time> · ${count} invitation${count === 1 ? "" : "s"}</span>
                ${order.mode === "test" ? "<small>Test order · No money charged</small>" : ""}
              </span>
              <span class="order-status" data-status="${escape(order.status)}">${escape(status)}</span>
              <span class="order-amount"><strong>${escape(money(order.amount, order.currency))}</strong><small>Including tax</small></span>
              <span class="order-disclosure"><span class="vz-sr-only">Payment details</span>${icon("chevron")}</span>
            </summary>
            <div class="order-details">
              <dl>
                ${field("Order ID", order.orderId)}
                ${order.status === "pending" ? field("Payment", "We’re confirming your payment. Please don’t pay again.") : ""}
                ${order.status === "failed" ? field("Payment", "If your account was debited, check the status in your cart before retrying.") : ""}
                ${order.payments
                  .map(
                    (payment) =>
                      field("Payment ID", payment.paymentId) +
                      field(
                        "Payment method",
                        !payment.method || payment.method === "unknown"
                          ? "Not provided"
                          : payment.method.toUpperCase(),
                      ),
                  )
                  .join("")}
                ${refunded ? field("Refunded", money(refunded, order.currency)) : ""}
                ${(order.refunds || []).map((r) => field("Refund · " + r.status, [money(r.amount, order.currency), r.id, r.bank && "Bank reference " + r.bank].filter(Boolean).join(" · "))).join("")}
                ${field(count > 1 ? "Invitations" : "Invitation", names)}
              </dl>
              ${canInvoice ? "" : "<p>Invoice available after payment</p>"}
            </div>
          </details>
          ${canInvoice ? `<a class="order-invoice" href="/downloads/invoices/${encodeURIComponent(order.id)}/" download aria-label="Download PDF invoice for ${escape(names)}" title="Download PDF invoice">${icon("download")}<span>Invoice PDF</span></a>` : ""}`;
        showThumbnail(card.querySelector(".order-art"));
        container.append(card);
        if (location.hash === "#orders" && order.id === selectedOrder) {
          card.querySelector("details").open = true;
          card.querySelector("summary").focus({ preventScroll: true });
          card.scrollIntoView({ block: "nearest" });
        }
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
    products = new Map(catalogue.map((product) => [product.id, product]));
    scope.querySelectorAll("[data-order-product]").forEach(showThumbnail);
  };
}
