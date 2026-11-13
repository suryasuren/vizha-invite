import { notify } from "@/lib/notifications";

export function initializeReviewEmailTest(scope, { setBusy }) {
  let pending = false;
  let controller;
  scope.onDispose(() => controller?.abort());
  return {
    get pending() {
      return pending;
    },
    async send(items, details) {
      if (
        pending ||
        process.env.NODE_ENV !== "development" ||
        !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
      )
        return;
      const button = scope.querySelector(".cart-review");
      const status = scope.querySelector("#cart-review-status");
      const label = button.innerHTML;
      pending = true;
      setBusy(true);
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      button.innerHTML =
        '<span class="cart-save-spinner" aria-hidden="true"></span><span>Preparing test email…</span>';
      controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 255000);
      try {
        const enabled = await fetch("/api/dev/review-email/", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (enabled.status === 404) return;
        if (!enabled.ok)
          throw new Error(
            "Test email setup could not be checked. Your order review is still available.",
          );
        const settings = await enabled.json();
        if (!settings.enabled) return;
        status.textContent =
          "Preparing every invitation page and sending your test email…";
        const response = await fetch("/api/dev/review-email/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ customerName: details.name, items }),
        });
        const result = await response.json();
        if (!response.ok)
          throw new Error(
            result.error ||
              "Could not complete the test email. Your cart is unchanged.",
          );
        const accepted = result.results.filter(
          (r) => r.status === "accepted",
        ).length;
        const existing = result.results.filter(
          (r) => r.status === "already-accepted",
        ).length;
        const failed = result.results.length - accepted - existing;
        const message = failed
          ? `${accepted + existing} of ${result.results.length} test emails accepted. Some invitations could not be sent; check Resend before retrying. Your cart is unchanged.`
          : accepted
            ? `${accepted} test email${accepted === 1 ? "" : "s"} accepted for ${result.recipient}.${existing ? ` ${existing} already sent.` : ""} Check your inbox. No payment was taken.`
            : "This invitation version has already been emailed. Check your test inbox. No payment was taken.";
        if (!scope.disposed) {
          status.textContent = message;
          notify(message, failed ? "error" : "info", "cart-test-email");
        }
      } catch (error) {
        if (!scope.disposed) {
          const message =
            error.name === "AbortError"
              ? "The email test is taking longer than expected. Check your inbox and Resend before trying again."
              : error.message;
          status.textContent = message;
          notify(message, "error", "cart-test-email");
        }
      } finally {
        clearTimeout(timer);
        pending = false;
        setBusy(false);
        if (!scope.disposed) {
          button.innerHTML = label;
          button.removeAttribute("aria-busy");
        }
      }
    },
  };
}
