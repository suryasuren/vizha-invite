import { requestJSON } from "../../lib/browser/http.js";
import { money } from "./checkout.js";
let checkoutScript;

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (checkoutScript) return checkoutScript;
  checkoutScript = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timeout = setTimeout(() => fail(), 15000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      checkoutScript = null;
      reject(
        new Error(
          "Secure checkout could not load. Check your connection and try again.",
        ),
      );
    }
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timeout);
      if (window.Razorpay) resolve(window.Razorpay);
      else fail();
    };
    document.head.append(script);
  });
  return checkoutScript;
}

export function initializeRazorpay(scope, { prepare, onPaid, onPriceChange }) {
  const $ = (selector) => scope.querySelector(selector);
  let enabled = false;
  let busy = false;
  let busyLabel = "Preparing payment…";
  let total = null;
  let active;
  let pending;
  let completed = false;
  let confirming = false;
  let awaitingConfirmation = false;
  const say = (message) => {
    if (!scope.disposed) $("#cart-payment-status").textContent = message;
  };
  const setBusy = (value, label) => {
    if (label) busyLabel = label;
    else if (value && !busy) busyLabel = "Preparing payment…";
    busy = value;
    if (scope.disposed) return;
    const available = Number.isSafeInteger(total) && total > 0;
    $("#cart-pay").disabled =
      value || !enabled || !available || completed || awaitingConfirmation;
    $("#cart-pay").setAttribute("aria-busy", String(value));
    $("#cart-pay-label").textContent = value
      ? busyLabel
      : completed
        ? "Payment complete"
        : awaitingConfirmation
          ? "Awaiting confirmation"
          : available
            ? `Pay ${money(total)}`
            : "Pay securely";
    $("#cart-pay-lock").hidden = value || completed || awaitingConfirmation;
    $("#cart-check-payment").disabled = value;
  };
  async function request(action, body) {
    try {
      return await requestJSON(
        scope,
        `/api/payments/${action}/`,
        {
          method: body ? "POST" : "GET",
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        },
        {
          timeoutMs: 30000,
          maxBytes: 65536,
          message: "Payment status could not be checked.",
        },
      );
    } catch (error) {
      if (
        !scope.disposed &&
        ["UNAUTHENTICATED", "PROFILE_REQUIRED"].includes(error.code)
      )
        scope.navigate("/login/?next=/cart/");
      throw error;
    }
  }

  function remember(orderId) {
    pending = orderId;
    if (!scope.disposed) $("#cart-check-payment").hidden = false;
  }
  async function display(result) {
    awaitingConfirmation = result.status === "pending";
    if (result.status === "paid") {
      completed = true;
      say(
        `Test payment confirmed. Reference: ${result.paymentId}. Your purchase is saved in order history. No real money was charged. View your order for delivery details.`,
      );
      try {
        await onPaid?.(result);
      } catch {
        say(
          "Your payment is confirmed, but the updated cart could not load. Refresh the page or check payment status again. Do not pay again.",
        );
      }
    } else if (result.status === "refunded") {
      completed = true;
      say(`This test payment was refunded. Order: ${result.orderId}.`);
    } else if (result.status === "pending") {
      say(
        "Your payment is awaiting confirmation. Do not pay again. Use Check payment status in a moment.",
      );
    } else if (result.status === "failed") {
      say(
        result.declined
          ? "Your bank declined this payment. Check with your bank or choose another payment method. If debited, check the status before retrying."
          : "The payment attempt failed. If debited, check the status before retrying. Your cart is saved.",
      );
    } else {
      say("No completed payment was found. You can resume secure checkout.");
    }
    return result.status;
  }
  async function check(closed = false) {
    if (!pending || busy || completed || scope.disposed) return;
    setBusy(true, "Checking payment…");
    say("Checking payment status…");
    try {
      const status = await display(
        await request("status", { orderId: pending }),
      );
      if (closed === true && status === "created")
        say(
          "Checkout closed. Your cart is saved. If you were debited, check the status again before paying.",
        );
    } catch (error) {
      awaitingConfirmation = true;
      say(
        `${error.message} Keep reference ${pending} and check again before paying.`,
      );
    } finally {
      setBusy(false);
      if (closed === true && !scope.disposed && !completed)
        $(awaitingConfirmation ? "#cart-check-payment" : "#cart-pay").focus();
    }
  }
  const ready = request("config")
    .then((result) => {
      enabled = result.enabled === true && result.mode === "test";
      if (!enabled)
        say(
          "Test payments are not available right now. Your invitations are saved.",
        );
      if (/^order_[A-Za-z0-9]+$/.test(result.pendingOrderId || "")) {
        remember(result.pendingOrderId);
        awaitingConfirmation = true;
      }
      setBusy(false);
      if (pending) return check();
    })
    .catch(() => {
      enabled = false;
      setBusy(false);
      say(
        "Test payments are not available right now. Your invitations are saved. Please refresh to try again.",
      );
    });
  scope.listen($("#cart-check-payment"), "click", check);
  if (pending) $("#cart-check-payment").hidden = false;
  scope.listen($("#cart-pay"), "click", async () => {
    if (busy || !total || !enabled || completed || awaitingConfirmation) return;
    const displayedTotal = total;
    setBusy(true);
    say("Preparing secure test checkout…");
    let handedOff = false;
    try {
      const prepared = await prepare();
      if (scope.disposed) return;
      if (!prepared) {
        say("");
        return;
      }
      const snapshot = structuredClone(prepared);
      if (snapshot.expectedTotal !== displayedTotal) {
        say(
          "Your cart total has changed. Check the updated summary and select Pay again.",
        );
        return;
      }
      const Razorpay = await loadRazorpay();
      if (scope.disposed) return;
      const order = await request("orders", snapshot);
      remember(order.orderId);
      if (scope.disposed) return;
      if (["paid", "pending", "refunded"].includes(order.status)) {
        await display(order);
        return;
      }
      if (order.amount !== snapshot.expectedTotal) {
        total = order.amount;
        onPriceChange(order.totals);
        say(
          `The server total has changed to ${money(order.amount)} including GST. Review this amount and select Pay to continue.`,
        );
        return;
      }
      let finished = false;
      active = new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency,
        name: "Vizha Invites",
        description: "Digital invitations · Test payment",
        prefill: order.prefill,
        notes: { integration: "vizha-test" },
        retry: { enabled: true },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (finished || confirming || scope.disposed) return;
            awaitingConfirmation = true;
            setBusy(false);
            return check(true);
          },
        },
        handler: async (response) => {
          finished = true;
          confirming = true;
          awaitingConfirmation = true;
          setBusy(true, "Confirming payment…");
          say("Verifying your test payment securely…");
          try {
            let result = await request("verify", {
              orderId: order.orderId,
              ...response,
            });
            for (
              let attempt = 0;
              result.status === "pending" && attempt < 3 && !scope.disposed;
              attempt++
            ) {
              await new Promise((resolve) => setTimeout(resolve, 3000));
              result = await request("status", { orderId: order.orderId });
            }
            await display(result);
          } catch (error) {
            say(
              `Payment confirmation is incomplete. ${error.message} Use Check payment status; do not pay again.`,
            );
          } finally {
            confirming = false;
            setBusy(false);
            if (!scope.disposed && $("#payment-receipt").hidden)
              ($("#cart-layout").hidden
                ? $("#main")
                : $("#cart-check-payment")
              ).focus({ preventScroll: true });
          }
        },
      });
      active.on("payment.failed", (response) => {
        if (finished || confirming || scope.disposed) return;
        say(
          response?.error?.source === "bank"
            ? "Your bank declined the payment. Check with your bank or try another method. If debited, check the status first."
            : "The payment attempt failed. Your cart is saved. If debited, check payment status before retrying.",
        );
      });
      active.open();
      handedOff = true;
      setBusy(true, "Complete in Razorpay…");
      say(
        "Complete the test payment in Razorpay. No real money will be charged.",
      );
    } catch (error) {
      say(`${error.message} Your cart is saved.`);
    } finally {
      if (!handedOff) setBusy(false);
    }
  });
  scope.onDispose(() => active?.close());
  return {
    get enabled() {
      return enabled;
    },
    ready,
    get busy() {
      return busy;
    },
    setTotal(amount) {
      total = amount;
      setBusy(busy);
    },
  };
}
