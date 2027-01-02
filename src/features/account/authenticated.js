import { requestJSON } from "../../lib/browser/http.js";
import { skeletonMarkup } from "../../lib/loading-skeleton.js";
import { initializeTabIndicator } from "@/lib/tab-indicator";
import { responsiveImageAttributes } from "../../lib/responsive-image.js";
import { assetURL } from "../storefront/catalogue-client";
import { notify } from "@/lib/notifications";
import { clearAccountCart } from "../personalization/account-cart";
import { publishSessionChange } from "@/lib/browser/session-sync";
import { initializeInvoiceDownloads } from "./invoice-download";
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
  const syncInvoices = initializeInvoiceDownloads(scope);
  const container = scope.querySelector("#account-orders"),
    more = scope.querySelector("#account-orders-more");
  const icon = (name) =>
    `<svg aria-hidden="true"><use href="#account-${name}" /></svg>`;
  const recent = scope.querySelector("#recent-order");
  let selectedOrder = new URLSearchParams(location.search).get("order");
  const skeleton = recent.innerHTML;
  let products = new Map();
  function showThumbnail(frame) {
    const product = products.get(Number(frame.dataset.orderProduct));
    if (!product?.image) return;
    const history = frame.classList.contains("order-art");
    const width = history ? 104 : 72;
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
        <a class="recent-view" href="#orders" data-recent-id="${escape(order.id)}" aria-label="View recent order">View</a>
      </div>
    </div>`;
    showThumbnail(recent.querySelector("[data-order-product]"));
  }
  const filters = scope.querySelectorAll("[data-order-filter]");
  const moveFilter = initializeTabIndicator(scope, {
    container: ".order-filters",
    tab: "[data-order-filter]",
    active: '[data-order-filter][aria-pressed="true"]',
    className: "order-filter-indicator",
    group: "order-filters",
    timing: { duration: 220, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
  });
  const search = scope.querySelector("#order-search");
  let statusFilter = "all";
  let renderedFilter = "all";
  let page = 1;
  let request;
  let searchTimer;
  let initialized = false;

  function filter(status, delay = 0) {
    if (status !== statusFilter) {
      statusFilter = status;
      for (const button of filters)
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.orderFilter === status),
        );
      moveFilter();
    }
    page = 1;
    selectedOrder = null;
    request?.abort();
    scope.clearTimeout(searchTimer);
    more.disabled = true;
    container.setAttribute("aria-busy", "true");
    if (delay) searchTimer = scope.setTimeout(load, delay);
    else void load();
  }
  for (const button of filters)
    scope.listen(button, "click", () => filter(button.dataset.orderFilter));
  scope.listen(search, "input", (event) => {
    if (!event.isComposing) filter(statusFilter, 250);
  });
  scope.listen(search, "compositionend", () => filter(statusFilter, 250));
  scope.listen(container, "click", async (event) => {
    if (event.target.closest("[data-order-reset]")) {
      search.value = "";
      filter("all");
      search.focus();
    }
    const copy = event.target.closest("[data-copy-order]");
    if (!copy) return;
    try {
      await navigator.clipboard.writeText(copy.dataset.copyOrder);
      if (!scope.disposed) notify("Order ID copied.", "success");
    } catch {
      if (!scope.disposed)
        notify("Couldn't copy. Select the full order ID in View details.");
    }
  });
  scope.listen(recent, "click", (event) => {
    if (event.target.closest("[data-order-retry]")) void load();
    const view = event.target.closest(".recent-view");
    if (!view) return;
    const details = container.querySelector("details");
    if (
      details &&
      statusFilter === "all" &&
      !search.value &&
      container.getAttribute("aria-busy") === "false"
    ) {
      details.open = true;
      return;
    }
    search.value = "";
    filter("all");
    selectedOrder = view.dataset.recentId;
  });

  async function load() {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const first = page === 1;
    const params = new URLSearchParams({ page: String(page) });
    const q = search.value.trim();
    if (q) params.set("q", q);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const filtered = !!q || statusFilter !== "all";
    more.disabled = true;
    container.setAttribute("aria-busy", "true");
    if (!initialized) {
      recent.setAttribute("aria-busy", "true");
      recent.innerHTML = skeleton;
      if (!container.firstElementChild)
        container.innerHTML = skeletonMarkup("orders");
    }
    try {
      const result = await requestJSON(
        scope,
        `/api/orders/?${params}`,
        { signal },
        { message: "Your orders could not be loaded." },
      );
      if (scope.disposed || signal.aborted) return;
      if (first) container.replaceChildren();
      for (const button of filters) {
        button.querySelector("span").textContent =
          `(${result.counts[button.dataset.orderFilter]})`;
        button.disabled = false;
      }
      search.disabled = false;
      if (!result.orders.length && first && filtered) {
        container.innerHTML = `<div class="account-empty"><h3>No matching orders</h3><p>Try a different order ID, design name or status.</p><button type="button" class="button button-outline" data-order-reset>Clear filters</button></div>`;
      } else if (!result.orders.length && first) {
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
        if (first && !filtered && order === result.orders[0])
          showRecent(order, date, canInvoice, status);
        const deliveryStates = {
          not_queued: "not scheduled for this test order",
          queued: "queued",
          leased: "preparing",
          sending: "sending",
          accepted: "sent, awaiting delivery confirmation",
          delivered: "delivered",
          delayed: "delayed",
          bounced: "not delivered",
          failed: "not delivered",
          suppressed: "not delivered",
          uncertain: "send unconfirmed, contact support before retrying",
          dead: "failed, contact support without paying again",
          cancelled: "cancelled",
        };
        const delivery = order.items
          .filter((item) => item.videoDelivery || item.cardDelivery)
          .map((item) => {
            const type = item.videoDelivery ? "video" : "e-invitation";
            return `${item.name} ${type} email ${deliveryStates[item.videoDelivery || item.cardDelivery]}`;
          })
          .join(" · ");
        const count = order.items.length;
        const name = order.items[0]?.name || "Invitation order";
        const names = order.items.map((item) => item.name).join(", ") || name;
        const field = (label, value) =>
          `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`;
        card.innerHTML = `
          <div class="account-order-body">
            <span class="order-art" data-order-product="${escape(order.items[0]?.productId)}">${icon("receipt")}</span>
            <div class="account-order-description">
              <div class="order-title">
                <h3 title="${escape(names)}">${escape(name)}${count > 1 ? ` +${count - 1} more` : ""}</h3>
                <span class="order-status" data-status="${escape(order.status)}">${escape(status)}</span>
              </div>
              <div class="order-reference">
                <span class="vz-sr-only">Order ID</span>
                <strong title="${escape(order.orderId)}">${escape(order.orderId)}</strong>
                <button type="button" data-copy-order="${escape(order.orderId)}" title="Copy order ID" aria-label="Copy order ID ${escape(order.orderId)}">${icon("copy")}</button>
              </div>
              <div class="order-meta">
                <time datetime="${escape(order.createdAt)}">${icon("calendar")}${escape(date)}</time>
                <span class="order-amount"><strong>${escape(money(order.amount, order.currency))}</strong><small>Including tax</small></span>
              </div>
            </div>
          </div>
          <div class="order-actions">
          ${canInvoice ? `<a class="order-invoice" href="/downloads/invoices/${encodeURIComponent(order.id)}/" download aria-label="Download PDF invoice for ${escape(names)}" title="Download PDF invoice">${icon("download")} Invoice PDF</a>` : ""}
          <details>
            <summary><span>View details</span><span>Hide details</span>${icon("arrow")}</summary>
            <div class="order-details">
              <dl>
                ${field("Order ID", order.orderId)}
                ${order.mode === "test" ? field("Test order", delivery ? "No money charged · " + delivery : "No money charged") : ""}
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
          </div>`;
        showThumbnail(card.querySelector(".order-art"));
        container.append(card);
        if (location.hash === "#orders" && order.id === selectedOrder) {
          selectedOrder = null;
          card.querySelector("details").open = true;
          card.querySelector("summary").focus({ preventScroll: true });
          card.scrollIntoView({ block: "nearest" });
        }
      }
      syncInvoices();
      if (first && renderedFilter !== statusFilter) {
        renderedFilter = statusFilter;
        scope.motion.enter(container, "order-results");
      }
      initialized = true;
      more.hidden = !result.hasMore;
      more.textContent = "Load more orders";
      page++;
    } catch (error) {
      if (signal.aborted) return;
      if (!scope.disposed && error.status === 401) {
        scope.navigate("/login/?next=/account/");
        return;
      }
      if (!scope.disposed) {
        notify(error.message, "error", "account-orders");
        more.hidden = false;
        more.textContent = "Try again";
        if (first) {
          if (!initialized)
            recent.innerHTML = `<div class="recent-empty"><p>Couldn’t load your order.</p><button type="button" class="dashboard-link" data-order-retry>Try again</button></div>`;
          container.textContent =
            "Your purchase history is temporarily unavailable.";
        }
      }
    } finally {
      if (!scope.disposed && !signal.aborted) {
        container.setAttribute("aria-busy", "false");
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
