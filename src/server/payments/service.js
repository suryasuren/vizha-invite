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
      if (!product || product.format !== "digital")
        throw new PaymentError(
          "This checkout supports available digital invitations only. Printed shipping is not yet configured.",
        );
      if (
        !["basic", "studio"].includes(item.origin) ||
        !["ta", "te", "kn", "ml", "hi", "en"].includes(item.language)
      )
        throw new PaymentError("Please review your invitation before paying.");
      try {
        item = validatePersonalization(item);
      } catch {
        throw new PaymentError(
          "This invitation’s saved content is invalid. Reopen it from your cart before paying.",
        );
      }
      prices.push(product.price);
      // Preserve the purchased draft; editable client prices are never trusted.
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
const ignoreReconciliation = async () => {};

export function paymentService({
  config,
  store,
  api,
  onOrder = ignoreOrder,
  onReconciled = ignoreReconciliation,
  loadProducts = async () => {
    throw new PaymentError("The product catalogue is unavailable.", 503);
  },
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
  async function findClaimedOrder(receipt) {
    const existing = await api(
      `orders?receipt=${encodeURIComponent(receipt)}&count=100`,
    );
    const matches = providerItems(existing).filter(
      (entry) => recordObject(entry) && entry.receipt === receipt,
    );
    if (matches.length !== 1)
      throw new PaymentError(
        `Order creation is pending. Please retry shortly; if it persists, contact support with reference ${receipt}.`,
        409,
      );
    return matches[0];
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
  async function reconcile(record, paymentId) {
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
    const paid = payments.find(
      (p) =>
        paymentPattern.test(p.id) &&
        p.order_id === record.orderId &&
        p.amount === record.totals.total &&
        p.currency === record.currency &&
        p.status === "captured" &&
        p.captured === true &&
        !p.amount_refunded,
    );
    if (
      paid &&
      order.status === "paid" &&
      order.amount_paid === record.totals.total &&
      order.amount_due === 0
    ) {
      await store.insert(`paid-${record.orderId}`, {
        orderId: record.orderId,
        paymentId: paid.id,
        amount: record.totals.total,
        currency: record.currency,
        mode: "test",
        verifiedAt: new Date().toISOString(),
      });
      await onReconciled(record, { status: "paid", payment: paid });
      // Test payments never invoke live fulfilment, email delivery or publishing.
      return {
        status: "paid",
        orderId: record.orderId,
        paymentId: paid.id,
        amount: record.totals.total,
        mode: "test",
      };
    }
    const status = payments.some(
      (p) => p.status === "refunded" || p.amount_refunded > 0,
    )
      ? "refunded"
      : payments.some((p) => ["authorized", "captured"].includes(p.status)) ||
          order.status === "paid"
        ? "pending"
        : payments.length && payments.every((p) => p.status === "failed")
          ? "failed"
          : "created";
    const observed =
      payments.find((p) => p.amount_refunded > 0 || p.status === "refunded") ||
      payments.find((p) =>
        ["authorized", "captured", "failed"].includes(p.status),
      );
    await onReconciled(record, { status, payment: observed });
    return { status, orderId: record.orderId, mode: "test" };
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
    // Fetch current state; late failed/authorized events cannot overwrite paid.
    const result = await reconcile(record);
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
      // Never automatically repeat an uncertain Orders POST after a crash/timeout.
      // The receipt in the immutable claim supports operator reconciliation.
      const receipt = `vzt_${fingerprint.slice(0, 32)}`;
      const claimed = await store.insert(`claim-${fingerprint}`, {
        receipt,
        prepared,
        owner: digest(owner),
        createdAt: new Date().toISOString(),
      });
      const order = claimed
        ? await api("orders", {
            amount: prepared.totals.total,
            currency: prepared.currency,
            receipt,
            partial_payment: false,
            notes: { integration: "vizha-test", reference: receipt },
          })
        : await findClaimedOrder(receipt);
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
      // Recovery never creates a provider order or releases the immutable claim.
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
    processWebhook,
  };
}
