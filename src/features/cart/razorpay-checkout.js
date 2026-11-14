const pendingKey = "vizha-razorpay-order-v1";
let checkoutScript;

export function loadRazorpay() {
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

export function initializeRazorpay(scope) {
  const $ = (selector) => scope.querySelector(selector);
  let enabled = false;
  let busy = false;
  let review;
  let active;
  let pending;
  let completed = false;
  let confirming = false;
  try {
    pending = localStorage.getItem(pendingKey);
  } catch {}
  if (!/^order_[A-Za-z0-9]+$/.test(pending || "")) pending = null;
  const say = (message) => {
    if (!scope.disposed) $("#cart-payment-status").textContent = message;
  };
  const setBusy = (value) => {
    busy = value;
    if (scope.disposed) return;
    $("#cart-pay").disabled = value || !enabled || !review || completed;
    $("#cart-pay").setAttribute("aria-busy", String(value));
    $("#cart-check-payment").disabled = value;
  };
  async function request(action, body) {
    const response = await fetch(`/api/payments/${action}/`, {
      method: body ? "POST" : "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "Payment status could not be checked.");
    return result;
  }
  function remember(orderId) {
    pending = orderId;
    try {
      localStorage.setItem(pendingKey, orderId);
    } catch {}
    if (!scope.disposed) $("#cart-check-payment").hidden = false;
  }
  function display(result) {
    if (result.status === "paid") {
      completed = true;
      say(
        `Test payment confirmed. Reference: ${result.paymentId}. No real money was charged. Your invitations remain in the cart; live delivery has not been started.`,
      );
    } else if (result.status === "refunded") {
      completed = true;
      say(`This test payment was refunded. Order: ${result.orderId}.`);
    } else if (result.status === "pending") {
      say(
        "Your payment is awaiting confirmation. Do not pay again. Use Check payment status in a moment.",
      );
    } else if (result.status === "failed") {
      say(
        "The payment attempt failed. You can retry securely using the same order.",
      );
    } else {
      say("No completed payment was found. You can resume secure checkout.");
    }
    return result.status;
  }
  async function check() {
    if (!pending || busy) return;
    setBusy(true);
    say("Checking payment status…");
    try {
      display(await request("status", { orderId: pending }));
    } catch (error) {
      say(
        `${error.message} Keep reference ${pending} and check again before paying.`,
      );
    } finally {
      setBusy(false);
    }
  }
  const ready = request("config")
    .then((result) => {
      enabled = result.enabled === true && result.mode === "test";
      setBusy(false);
      if (pending) return check();
    })
    .catch(() => {
      say(
        "Test payments are not available right now. Your invitations are saved.",
      );
    });
  scope.listen($("#cart-check-payment"), "click", check);
  if (pending) $("#cart-check-payment").hidden = false;
  scope.listen($("#cart-pay"), "click", async () => {
    if (busy || !review || !enabled || completed) return;
    const snapshot = structuredClone(review);
    setBusy(true);
    say("Preparing secure test checkout…");
    let handedOff = false;
    try {
      const Razorpay = await loadRazorpay();
      if (scope.disposed) return;
      const order = await request("orders", snapshot);
      remember(order.orderId);
      if (scope.disposed) return;
      if (["paid", "pending", "refunded"].includes(order.status)) {
        display(order);
        return;
      }
      if (order.amount !== snapshot.expectedTotal) {
        review.expectedTotal = order.amount;
        $("#cart-pay").textContent =
          `Pay ₹${(order.amount / 100).toFixed(2)} · Test mode`;
        say(
          `The server total has changed to ₹${(order.amount / 100).toFixed(2)} including GST. Review this amount and select Pay to continue.`,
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
        prefill: { ...order.prefill, method: snapshot.method },
        notes: { integration: "vizha-test" },
        retry: { enabled: true },
        modal: {
          confirm_close: true,
          ondismiss: () => {
            if (finished || confirming || scope.disposed) return;
            setBusy(false);
            say(
              "Checkout closed. Your cart is saved. Check payment status before retrying if you completed a payment.",
            );
            $("#cart-pay").focus();
          },
        },
        handler: async (response) => {
          finished = true;
          confirming = true;
          say("Verifying your test payment securely…");
          try {
            let result = await request("verify", {
              orderId: order.orderId,
              ...response,
            });
            // A successful signature alone does not prove capture. Reconcile
            // authorization/capture delays without opening another payment.
            for (
              let attempt = 0;
              result.status === "pending" && attempt < 3 && !scope.disposed;
              attempt++
            ) {
              await new Promise((resolve) => setTimeout(resolve, 3000));
              result = await request("status", { orderId: order.orderId });
            }
            display(result);
          } catch (error) {
            say(
              `Payment confirmation is incomplete. ${error.message} Use Check payment status; do not pay again.`,
            );
          } finally {
            confirming = false;
            setBusy(false);
            if (!scope.disposed) $("#cart-check-payment").focus();
          }
        },
      });
      active.on("payment.failed", () =>
        say(
          "The payment attempt failed. Retry in Razorpay or close checkout; your cart is saved.",
        ),
      );
      active.open();
      handedOff = true;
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
    invalidate() {
      review = null;
      completed = false;
      setBusy(busy);
    },
    review(payload) {
      review = structuredClone(payload);
      completed = false;
      $("#cart-pay").textContent =
        `Pay ₹${(payload.expectedTotal / 100).toFixed(2)} · Test mode`;
      setBusy(busy);
    },
  };
}
