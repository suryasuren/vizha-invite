import { notify } from "@/lib/notifications";
import { clearAccountCart } from "../personalization/account-cart";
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
  const recent = scope.querySelector("#account-recent-orders");
  const container = scope.querySelector("#account-orders"),
    more = scope.querySelector("#account-orders-more");
  let page = 1,
    loading = false;
  async function load() {
    if (loading) return;
    loading = true;
    more.disabled = true;
    try {
      const response = await scope.fetch(`/api/orders/?page=${page}`, {
        cache: "no-store",
        credentials: "same-origin",
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 401) {
        scope.navigate("/login/?next=/account/");
        return;
      }
      const result = await response.json();
      if (!response.ok)
        throw Error(result.error || "Your orders could not be loaded.");
      if (scope.disposed) return;
      if (page === 1) {
        container.replaceChildren();
        recent.innerHTML = result.orders.length
          ? result.orders
              .slice(0, 2)
              .map((order) => {
                const date = new Date(order.createdAt).toLocaleDateString(
                  "en-IN",
                  {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  },
                );
                return `<article class="account-recent-order"><div><h3>${escape(order.items.map((item) => item.name).join(", "))}</h3><p>${escape(date)}${order.mode === "test" ? " · Test payment" : ""}</p></div><strong>${escape(money(order.amount, order.currency))}</strong><span class="account-order-status">${escape(order.status)}</span></article>`;
              })
              .join("")
          : '<div class="account-recent-empty"><svg aria-hidden="true"><use href="#bag" /></svg><h3>Your first celebration awaits.</h3><p>Once you place an order, you’ll find your purchase and payment details here.</p><a href="/e-invitations/">Find an invitation <svg aria-hidden="true"><use href="#arrow" /></svg></a></div>';
      }
      if (!result.orders.length && page === 1)
        container.innerHTML =
          '<div class="empty-panel"><h2>Your first celebration awaits.</h2><p>Your purchases and payment details will appear here.</p><a class="button button-primary" href="/e-invitations/">Explore invitations</a></div>';
      for (const order of result.orders) {
        const card = document.createElement("article");
        card.className = "account-order-card";
        const date = new Date(order.createdAt).toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
        card.innerHTML = `<div class="account-order-heading"><h2>${escape(order.items.map((i) => i.name).join(", "))}</h2><strong>${escape(money(order.amount, order.currency))}</strong></div><div class="account-order-meta"><span class="account-order-status">${escape(order.status)}</span><span>${escape(date)}</span>${order.mode === "test" ? "<span>Test payment</span>" : ""}</div><dl><div><dt>Order ID</dt><dd>${escape(order.orderId)}</dd></div>${order.payments.map((p) => `<div><dt>Payment ID</dt><dd>${escape(p.paymentId)}</dd></div><div><dt>Paid via</dt><dd>${escape(p.method === "unknown" ? "Not provided" : p.method.toUpperCase())}</dd></div>${p.refundedAmount ? `<div><dt>Refunded amount</dt><dd>${escape(money(p.refundedAmount, order.currency))}</dd></div>` : ""}`).join("")}</dl>`;
        container.append(card);
      }
      more.hidden = !result.hasMore;
      more.textContent = "Load more orders";
      page++;
    } catch (error) {
      if (!scope.disposed) {
        notify(error.message, "error", "account-orders");
        more.hidden = false;
        more.textContent = "Try again";
        if (page === 1) {
          container.textContent =
            "Your purchase history is temporarily unavailable.";
          recent.innerHTML =
            '<p class="notice">Your orders couldn’t load. <a href="#orders">Open order history to try again.</a></p>';
        }
      }
    } finally {
      loading = false;
      if (!scope.disposed) more.disabled = false;
    }
  }
  scope.listen(more, "click", load);
  scope.querySelectorAll("[data-account-logout]").forEach((button) =>
    scope.listen(button, "click", async () => {
      button.disabled = true;
      button.textContent = "Signing out…";
      try {
        const response = await scope.fetch("/api/auth/sign-out/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
          credentials: "same-origin",
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok)
          throw Error("Sign-out could not be completed. Please try again.");
        clearAccountCart();
        // A full navigation clears cached private account renders after revocation.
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
}
