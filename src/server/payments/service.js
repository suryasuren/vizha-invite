import { adjustments } from "./adjustments.js";
import { createHash } from "node:crypto";
import { checkoutStates } from "../../features/cart/checkout-options.js";
import {
  quote,
  findCoupon,
  validateCheckout,
} from "../../features/cart/checkout.js";
import { PaymentError } from "./config.js";
import { validSignature } from "./razorpay.js";
import { validatePersonalization } from "../../lib/invitation-document.js";
import { authenticateWebhook, supportedWebhook } from "./webhook.js";

export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
const idPattern = /^order_[A-Za-z0-9]+$/;
// A claim whose Orders POST failed is re-attempted only after this grace
// period and only when Razorpay reports no order with its receipt, so an
// accepted-but-unanswered POST is recovered by receipt instead of repeated.
// Creating an order moves no money; attempts per checkout are bounded.
const claimGraceMs = 2 * 60 * 1000;
const claimAttempts = 3;
const paymentPattern = /^pay_[A-Za-z0-9]+$/;
const recordObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const minorUnits = (value) => Number.isSafeInteger(value) && value >= 0;

function providerItems(value) {
  if (!recordObject(value) || !Array.isArray(value.items))
    throw new PaymentError("The payment response could not be verified.", 502);
  return value.items;
}

function validatePayments(payments, record, paymentId) {
  const seen = new Set();
  for (const payment of payments) {
    if (
      !recordObject(payment) ||
      typeof payment.id !== "string" ||
      !paymentPattern.test(payment.id) ||
      seen.has(payment.id) ||
      !minorUnits(payment.amount) ||
      !minorUnits(payment.amount_refunded) ||
      payment.amount_refunded > payment.amount ||
      typeof payment.captured !== "boolean" ||
      !["created", "authorized", "captured", "refunded", "failed"].includes(
        payment.status,
      )
    )
      throw new PaymentError(
        "The payment response could not be verified.",
        502,
      );
    if (
      (paymentId && payment.id !== paymentId) ||
      payment.order_id !== record.orderId ||
      payment.amount !== record.totals.total ||
      payment.currency !== record.currency
    )
      throw new PaymentError("The payment does not match this order.", 409);
    seen.add(payment.id);
  }
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
}

export function prepareOrder(payload, products = []) {
  if (
    !payload ||
    !Array.isArray(payload.items) ||
    !payload.items.length ||
    payload.items.length > 5
  )
    throw new PaymentError(
      "Choose between one and five invitations for checkout.",
    );
  const ids = new Set();
  const prices = [];
  const items = payload.items
    .map((item) => {
      if (
        !item ||
        typeof item.id !== "string" ||
        !/^[a-zA-Z0-9-]{1,80}$/.test(item.id) ||
        ids.has(item.id)
      )
        throw new PaymentError(
          "Your cart has invalid or duplicate invitations. Please review it.",
        );
      ids.add(item.id);
      const product = products.find((p) => p.id === item.design);
      if (
        !product ||
        !["digital", "digital-e-invitation", "video-invitation"].includes(
          product.format,
        )
      )
        throw new PaymentError(
          "This checkout supports available digital and video invitations only. Printed shipping is not configured.",
        );
      if (!["ta", "te", "kn", "ml", "hi", "en"].includes(item.language))
        throw new PaymentError("Please review your invitation before paying.");
      if (product.format === "video-invitation") {
        if (
          item.origin !== "video" ||
          item.videoId !== product.videoId ||
          !item.fields ||
          typeof item.fields !== "object" ||
          Array.isArray(item.fields)
        )
          throw new PaymentError(
            "Reopen and save this video invitation before paying.",
          );
        if (
          item.language !== "en" ||
          (item.fontStyle || "template") !== "template"
        )
          throw new PaymentError(
            "Final video delivery currently supports English with the template lettering.",
          );
        const fields = Object.fromEntries(
          Object.entries(item.fields).filter(
            ([key, value]) =>
              typeof key === "string" &&
              key.length <= 100 &&
              typeof value === "string" &&
              value.length <= 500,
          ),
        );
        if (Object.keys(fields).length !== Object.keys(item.fields).length)
          throw new PaymentError(
            "This video invitation contains invalid wording.",
          );
        item = { ...item, fields, fontStyle: item.fontStyle || "template" };
      } else {
        if (!["basic", "studio"].includes(item.origin))
          throw new PaymentError(
            "Please review your invitation before paying.",
          );
        try {
          item = validatePersonalization(item);
        } catch {
          throw new PaymentError(
            "This invitation’s saved content is invalid. Reopen it from your cart before paying.",
          );
        }
      }
      prices.push(product.price);
      return {
        id: item.id,
        design: product.id,
        name: product.name,
        unitAmount: Math.round(product.price * 100),
        quantity: 1,
        ...(product.catalogProductId
          ? {
              catalogProductId: product.catalogProductId,
              variantId: product.variantId,
              productCode: product.code,
              sku: product.sku,
            }
          : {}),
        language: item.language,
        origin: item.origin,
        ...(item.origin === "video"
          ? {
              videoId: product.videoId,
              fields: item.fields,
              fontStyle: item.fontStyle || "template",
            }
          : {}),
        basic: item.basic || null,
        document: item.document || null,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  const d = payload.details || {};
  const { details, errors } = validateCheckout(
    {
      ...d,
      region: d.state,
      invoiceRequested: Boolean(d.invoice),
      company: d.invoice?.company,
      gstin: d.invoice?.gstin,
      billingAddress: d.invoice?.billingAddress,
    },
    { states: checkoutStates },
  );
  if (Object.keys(errors).length)
    throw new PaymentError(
      "Please complete your contact and billing details before paying.",
    );
  let coupon = null;
  if (payload.coupon) {
    if (typeof payload.coupon !== "string")
      throw new PaymentError("Invalid coupon.");
    try {
      coupon = findCoupon(payload.coupon);
    } catch {
      throw new PaymentError("This coupon is not available.");
    }
  }
  const totals = quote(prices, coupon);
  if (!Number.isSafeInteger(totals.total) || totals.total < 100)
    throw new PaymentError("The order amount is unavailable.");
  return {
    items,
    details,
    totals,
    currency: "INR",
    coupon: coupon?.code || null,
  };
}

/** @type {ReturnType<typeof import("../commerce/orders").commerceHooks>["onOrder"]} */
const ignoreOrder = async () => {};
/** @type {ReturnType<typeof import("../commerce/orders").commerceHooks>["onReconciled"]} */
const ignoreReconciliation = async () => undefined;

export function paymentService({
  config,
  store,
  api,
  onOrder = ignoreOrder,
  onReconciled = ignoreReconciliation,
  loadProducts = async () => {
    throw new PaymentError("The product catalogue is unavailable.", 503);
  },
  now = Date.now,
}) {
  async function owned(orderId, owner) {
    if (typeof orderId !== "string" || !idPattern.test(orderId))
      throw new PaymentError("Invalid order reference.");
    const record = await store.get(orderId);
    if (!record || record.owner !== digest(owner))
      throw new PaymentError(
        "This order is not available for your signed-in account.",
        404,
      );
    return record;
  }
  function publicOrder(record) {
    return {
      orderId: record.orderId,
      keyId: config.keyId,
      mode: "test",
      amount: record.totals.total,
      currency: record.currency,
      totals: record.totals,
      prefill: {
        name: record.details.name,
        email: record.details.email,
        contact: record.details.phone,
      },
    };
  }
  const pendingCreation = (receipt) =>
    new PaymentError(
      `Order creation is pending. Please retry shortly; if it persists, contact support with reference ${receipt}.`,
      409,
    );
  async function receiptOrders(receipt) {
    const existing = await api(
      `orders?receipt=${encodeURIComponent(receipt)}&count=100`,
    );
    return providerItems(existing).filter(
      (entry) => recordObject(entry) && entry.receipt === receipt,
    );
  }
  async function findClaimedOrder(receipt) {
    const matches = await receiptOrders(receipt);
    if (matches.length !== 1) throw pendingCreation(receipt);
    return matches[0];
  }
  function createProviderOrder(prepared, receipt) {
    return api("orders", {
      amount: prepared.totals.total,
      currency: prepared.currency,
      receipt,
      partial_payment: false,
      notes: { integration: "vizha-test", reference: receipt },
    });
  }
  /**
   * Resume an existing claim: recover its provider order by receipt or, when
   * Razorpay has none and the latest attempt is older than the grace period,
   * win a create-only attempt record and create the order once more.
   */
  async function resumeClaim(fingerprint, receipt, prepared) {
    const matches = await receiptOrders(receipt);
    if (matches.length === 1) return matches[0];
    if (matches.length === 0) {
      let latest = await store.get(`claim-${fingerprint}`);
      let attempts = 1;
      while (attempts < claimAttempts) {
        const next = await store.get(`attempt-${fingerprint}-${attempts + 1}`);
        if (!next) break;
        latest = next;
        attempts++;
      }
      const started = Date.parse(latest?.createdAt);
      if (
        attempts < claimAttempts &&
        Number.isFinite(started) &&
        now() - started >= claimGraceMs &&
        (await store.insert(`attempt-${fingerprint}-${attempts + 1}`, {
          receipt,
          createdAt: new Date(now()).toISOString(),
        }))
      )
        return createProviderOrder(prepared, receipt);
    }
    throw pendingCreation(receipt);
  }
  async function persistOrder(fingerprint, prepared, owner, userId, order) {
    const receipt = `vzt_${fingerprint.slice(0, 32)}`;
    if (
      !recordObject(order) ||
      typeof order.id !== "string" ||
      !idPattern.test(order.id) ||
      order.amount !== prepared.totals.total ||
      order.currency !== prepared.currency ||
      order.receipt !== receipt
    )
      throw new PaymentError(
        "Razorpay returned an unexpected order. Please contact support.",
        502,
      );
    const identity = {
      ...prepared,
      ...(userId ? { userId } : {}),
      receipt,
      orderId: order.id,
      owner,
      mode: "test",
    };
    let record = { ...identity, createdAt: new Date().toISOString() };
    if (!(await store.insert(order.id, record))) {
      record = await store.get(order.id);
      const existing = { ...record };
      delete existing.createdAt;
      if (
        JSON.stringify(canonical(existing)) !==
        JSON.stringify(canonical(identity))
      )
        throw new PaymentError("Persisted order identity mismatch.", 409);
    }
    const requestKey = `request-${fingerprint}`;
    if (!(await store.insert(requestKey, { orderId: order.id }))) {
      const existing = await store.get(requestKey);
      if (existing?.orderId !== order.id)
        throw new PaymentError("Persisted request identity mismatch.", 409);
    }
    await onOrder(record);
    return record;
  }
  async function reconcile(record, paymentId, event) {
    await onOrder(record);
    const order = await api(`orders/${record.orderId}`);
    if (
      !recordObject(order) ||
      !["created", "attempted", "paid"].includes(order.status) ||
      !minorUnits(order.amount_paid) ||
      !minorUnits(order.amount_due)
    )
      throw new PaymentError(
        "The payment response could not be verified.",
        502,
      );
    if (
      order.id !== record.orderId ||
      order.amount !== record.totals.total ||
      order.currency !== record.currency ||
      order.receipt !== record.receipt
    )
      throw new PaymentError(
        "The payment does not match this order. Please contact support.",
        409,
      );
    let payments;
    if (paymentId) payments = [await api(`payments/${paymentId}`)];
    else
      payments = providerItems(await api(`orders/${record.orderId}/payments`));
    validatePayments(payments, record, paymentId);
    // An automatic reversal of an uncaptured attempt can coexist with a
    // different, successful attempt on the same order.
    const reversed = payments.filter(
      (p) => p.status === "refunded" && !p.captured,
    );
    if (reversed.length > 5)
      throw new PaymentError("Payment history requires review.", 409);
    const reversals = [];
    for (const attempt of reversed) {
      const result = await adjustments(api, attempt);
      reversals.push({ paymentId: attempt.id, refunds: result.refunds });
      if (result.refunds.some((r) => r.id === event?.resourceId))
        event = undefined;
    }
    const captures = payments.filter(
      (p) =>
        (p.status === "captured" && p.captured) ||
        (p.status === "refunded" &&
          p.captured &&
          p.amount_refunded === p.amount),
    );
    if (captures.length > 1)
      throw new PaymentError(
        "Multiple payments require review. Do not pay again.",
        409,
      );
    const paid = captures[0];
    if (
      paid &&
      order.status === "paid" &&
      order.amount_paid === record.totals.total &&
      order.amount_due === 0
    ) {
      const details = await adjustments(api, paid, event);
      const full = paid.amount_refunded === paid.amount;
      await store.insert(`paid-${record.orderId}`, {
        orderId: record.orderId,
        paymentId: paid.id,
        amount: record.totals.total,
        currency: record.currency,
        mode: "test",
        verifiedAt: new Date().toISOString(),
      });
      const saved = await onReconciled(record, {
        status: full ? "refunded" : "paid",
        payment: paid,
        ...details,
        reversals,
      });
      if (full || saved?.status === "refunded")
        return { status: "refunded", orderId: record.orderId, mode: "test" };
      return {
        status: "paid",
        orderId: record.orderId,
        paymentId: paid.id,
        amount: record.totals.total,
        mode: "test",
        ...((saved?.refundedAmount || paid.amount_refunded) && {
          refundedAmount: saved?.refundedAmount || paid.amount_refunded,
        }),
        ...(saved?.status === "paid" && {
          receipt: {
            id: saved.id,
            paidAt: saved.paidAt,
            itemCount: saved.itemCount,
          },
        }),
      };
    }
    if (
      event?.resourceId ||
      event?.type === "order.paid" ||
      event?.type === "payment.captured"
    )
      throw new PaymentError("Payment update is awaiting verification.", 503);
    const observed =
      payments.find((p) => p.status === "authorized") ||
      payments.find((p) => p.status === "captured") ||
      payments
        .filter((p) => p.status === "failed")
        .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))[0];
    const status =
      order.status === "paid" ||
      payments.some((p) => !["failed", "refunded"].includes(p.status))
        ? "pending"
        : payments.length
          ? "failed"
          : "created";
    const saved = await onReconciled(record, {
      status,
      payment: observed,
      reversals,
    });
    if (saved?.status === "refunded")
      return { status: "refunded", orderId: record.orderId, mode: "test" };
    if (saved?.status === "paid")
      throw new PaymentError(
        "A payment is already recorded. Check order history before retrying.",
        409,
      );
    return {
      status: saved?.status ?? status,
      orderId: record.orderId,
      mode: "test",
      ...(status === "failed" &&
        observed?.error_source === "bank" && { declined: true }),
    };
  }
  async function processWebhook(event) {
    const eventKey = `event-${event.eventId}`;
    if (await store.get(eventKey)) return { received: true };
    if (!supportedWebhook(event)) return { received: true };
    const orderId = event.orderId;
    const record = await store.get(orderId);
    if (!record) {
      if (event.requiresRecord)
        throw new PaymentError("Order is not persisted yet. Retry event.", 503);
      return { received: true };
    }
    const result = await reconcile(record, undefined, event);
    await store.insert(eventKey, {
      type: event.type,
      orderId,
      result,
      processedAt: new Date().toISOString(),
    });
    return { received: true };
  }
  return {
    async create(payload, owner, userId) {
      const prepared = prepareOrder(payload, await loadProducts(payload));
      const fingerprint = digest(
        JSON.stringify(canonical({ owner: digest(owner), ...prepared })),
      );
      const requestKey = `request-${fingerprint}`;
      const previous = await store.get(requestKey);
      if (previous) {
        const record = await store.get(previous.orderId);
        if (!record)
          throw new PaymentError(
            "Order recovery is in progress. Please check again shortly.",
            503,
          );
        return { ...publicOrder(record), ...(await reconcile(record)) };
      }
      const receipt = `vzt_${fingerprint.slice(0, 32)}`;
      const claimed = await store.insert(`claim-${fingerprint}`, {
        receipt,
        prepared,
        owner: digest(owner),
        createdAt: new Date(now()).toISOString(),
      });
      const order = claimed
        ? await createProviderOrder(prepared, receipt)
        : await resumeClaim(fingerprint, receipt, prepared);
      const record = await persistOrder(
        fingerprint,
        prepared,
        digest(owner),
        userId,
        order,
      );
      return {
        ...publicOrder(record),
        ...(claimed ? { status: "created" } : await reconcile(record)),
      };
    },
    async recoverClaim(fingerprint, owner, userId) {
      if (
        typeof fingerprint !== "string" ||
        !/^[a-f0-9]{64}$/.test(fingerprint)
      )
        throw new PaymentError("Invalid recovery reference.");
      const claim = await store.get(`claim-${fingerprint}`);
      if (!claim || claim.owner !== digest(owner))
        throw new PaymentError(
          "Recovery is unavailable for this account.",
          404,
        );
      if (
        !recordObject(claim.prepared) ||
        claim.receipt !== `vzt_${fingerprint.slice(0, 32)}` ||
        digest(
          JSON.stringify(canonical({ owner: claim.owner, ...claim.prepared })),
        ) !== fingerprint
      )
        throw new PaymentError("Recovery claim could not be verified.", 503);
      const order = await findClaimedOrder(claim.receipt);
      const record = await persistOrder(
        fingerprint,
        claim.prepared,
        claim.owner,
        userId,
        order,
      );
      return { ...publicOrder(record), ...(await reconcile(record)) };
    },
    async verify(payload, owner) {
      const record = await owned(payload.orderId, owner);
      if (
        payload.razorpay_order_id !== record.orderId ||
        typeof payload.razorpay_payment_id !== "string" ||
        !paymentPattern.test(payload.razorpay_payment_id) ||
        !validSignature(
          `${record.orderId}|${payload.razorpay_payment_id}`,
          payload.razorpay_signature,
          config.secret,
        )
      )
        throw new PaymentError("Payment signature could not be verified.", 400);
      return reconcile(record, payload.razorpay_payment_id);
    },
    async status(orderId, owner) {
      return reconcile(await owned(orderId, owner));
    },
    async webhook(raw, signature, eventId) {
      return processWebhook(
        authenticateWebhook(raw, signature, eventId, config.webhookSecrets),
      );
    },
    async recheck(orderId, checkRefunds = false) {
      const record = await store.get(orderId);
      if (!record || record.orderId !== orderId || record.mode !== "test")
        throw new PaymentError("Missing recovery record.", 503);
      return reconcile(record, undefined, { checkRefunds });
    },
    processWebhook,
  };
}
