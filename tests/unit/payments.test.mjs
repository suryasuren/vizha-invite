import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { paymentConfig } from "../../src/server/payments/config.js";
import { paymentStore } from "../../src/server/payments/store.js";
import {
  paymentService as createPaymentService,
  prepareOrder as prepareProductOrder,
} from "../../src/server/payments/service.js";
import {
  validSignature,
  razorpayClient,
} from "../../src/server/payments/razorpay.js";
import { readBody, sameOrigin } from "../../src/server/payments/http.js";

const fixtureProducts = [
  { id: 1, name: "Silk & Temple", format: "digital", price: 249 },
];
const prepareOrder = (payload, products = fixtureProducts) =>
  prepareProductOrder(payload, products);
const paymentService = (options) =>
  createPaymentService({
    loadProducts: async () => fixtureProducts,
    ...options,
  });

const config = {
  keyId: "rzp_test_fixture",
  secret: "fixture-secret",
  dataKey: "ab".repeat(32),
  storage: "local",
  webhookSecrets: ["webhook-fixture", "old-webhook"],
};
const payload = () => ({
  items: [
    {
      id: "invitation-1",
      design: 1,
      origin: "basic",
      language: "en",
      basic: { people: ["A", "B"] },
      price: 0.01,
    },
  ],
  details: {
    name: "Test Guest",
    email: "test@example.com",
    phone: "9876543210",
    country: "IN",
    state: "Tamil Nadu",
  },
  expectedTotal: 1,
});
const sign = (body, key = config.secret) =>
  createHmac("sha256", key).update(body).digest("hex");
async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), "vizha-payments-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = paymentStore(config, directory);
  let order;
  let payments = [];
  let posts = 0;
  const api = async (path, body) => {
    if (path === "orders") {
      posts++;
      order = {
        ...body,
        id: "order_fixture",
        status: "created",
        amount_paid: 0,
        amount_due: body.amount,
      };
      return order;
    }
    if (path.startsWith("orders?receipt="))
      return { items: order ? [structuredClone(order)] : [] };
    if (path === "orders/order_fixture") return structuredClone(order);
    if (path === "orders/order_fixture/payments")
      return { items: structuredClone(payments) };
    if (path.startsWith("payments/pay_fixture/refunds?"))
      return {
        items: payments
          .filter((p) => p.amount_refunded)
          .map((p) => ({
            id: "rfnd_fixture",
            payment_id: p.id,
            currency: "INR",
            amount: p.amount_refunded,
            status: "processed",
            created_at: 1700000000,
          })),
      };
    if (path.startsWith("payments/"))
      return structuredClone(payments.find((p) => p.id === path.split("/")[1]));
    throw Error("Unexpected API path");
  };
  return {
    store,
    directory,
    api,
    service: paymentService({ config, store, api }),
    posts: () => posts,
    setPayment(status = "captured", extra = {}) {
      payments = [
        {
          id: "pay_fixture",
          order_id: "order_fixture",
          amount: 29382,
          currency: "INR",
          status,
          captured: status === "captured",
          amount_refunded: 0,
          ...extra,
        },
      ];
      if (status === "captured")
        Object.assign(order, {
          status: "paid",
          amount_paid: 29382,
          amount_due: 0,
        });
    },
    mutateOrder(patch) {
      Object.assign(order, patch);
    },
  };
}
const verification = () => ({
  orderId: "order_fixture",
  razorpay_order_id: "order_fixture",
  razorpay_payment_id: "pay_fixture",
  razorpay_signature: sign("order_fixture|pay_fixture"),
});

test("configuration rejects missing setup and all live keys", () => {
  const env = {
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: config.keyId,
    RAZORPAY_KEY_SECRET: config.secret,
    PAYMENT_DATA_KEY: config.dataKey,
  };
  assert.equal(paymentConfig(env).storage, "postgres");
  assert.equal(
    paymentConfig({ ...env, PAYMENT_STORE: "postgres" }).storage,
    "postgres",
  );
  for (const change of [
    { RAZORPAY_MODE: "live" },
    { RAZORPAY_KEY_ID: "rzp_live_fixture" },
    { PAYMENT_DATA_KEY: "short" },
    { RAZORPAY_KEY_SECRET: "" },
    { PAYMENT_STORE: "netlify" },
  ])
    assert.throws(() => paymentConfig({ ...env, ...change }));
});
test("server pricing ignores browser amounts, rejects unavailable products and invalid details", () => {
  assert.equal(prepareOrder(payload()).totals.total, 29382);
  const unknown = payload();
  unknown.items[0].design = 999;
  assert.throws(() => prepareOrder(unknown), /available digital/);
  assert.throws(
    () => prepareOrder(payload(), [{ id: 1, price: 249, format: "printed" }]),
    /shipping/,
  );
  const duplicate = payload();
  duplicate.items.push(duplicate.items[0]);
  assert.throws(() => prepareOrder(duplicate), /duplicate/);
  const invalid = payload();
  invalid.details.email = "bad";
  assert.throws(() => prepareOrder(invalid), /contact/);
  assert.throws(() => prepareOrder({ ...payload(), coupon: "FREE" }), /coupon/);
});
test("invalid purchase documents are rejected before claiming or contacting the payment provider", async (t) => {
  const f = await setup(t);
  const document = {
    version: 1,
    design: 1,
    language: "en",
    layers: [{ id: "title", type: "text", text: "Our celebration" }],
  };
  const invalid = [
    undefined,
    { invalid: true },
    { ...document, design: 2 },
    { ...document, language: "ta" },
    { ...document, layers: [] },
    { ...document, layers: [...document.layers, { type: "script" }] },
    { ...document, pages: [{ layers: null }] },
    { ...document, pages: Array.from({ length: 12 }, () => ({ ...document })) },
    { ...document, layers: [{ type: "image", src: "blob:temporary" }] },
    {
      ...document,
      layers: [{ type: "image", src: "https://example.com/a.png" }],
    },
    { ...document, pages: [{ ...document, pages: [{ ...document }] }] },
  ];
  for (const content of invalid) {
    const input = payload();
    input.items[0] = { ...input.items[0], origin: "studio", document: content };
    await assert.rejects(
      f.service.create(input, "owner"),
      /saved content is invalid/,
    );
  }
  const missingWording = payload();
  delete missingWording.items[0].basic;
  await assert.rejects(
    f.service.create(missingWording, "owner"),
    /saved content is invalid/,
  );
  assert.equal(f.posts(), 0);
  assert.deepEqual(
    await readdir(f.directory),
    [],
    "invalid work must not leave durable claims",
  );

  const input = payload();
  input.items[0] = {
    ...input.items[0],
    origin: "studio",
    document: { ...document, pages: [{ ...document, pageId: "second" }] },
  };
  const prepared = prepareOrder(input);
  assert.equal(prepared.items[0].document.pages.length, 1);
  assert.equal(prepared.items[0].document.layers[0].text, "Our celebration");
  assert.equal(
    input.items[0].document.layers[0].size,
    undefined,
    "validation must not mutate caller content",
  );
});
test("durable encrypted inserts are atomic, survive new instances and reject corrupt ciphertext", async (t) => {
  const f = await setup(t);
  const outcomes = await Promise.all(
    Array.from({ length: 12 }, () =>
      f.store.insert("example", { secret: "customer@example.com" }),
    ),
  );
  assert.equal(outcomes.filter(Boolean).length, 1);
  assert.deepEqual(await paymentStore(config, f.directory).get("example"), {
    secret: "customer@example.com",
  });
  const namespace = (await readdir(f.directory))[0];
  assert.doesNotMatch(
    await readFile(join(f.directory, namespace, "example"), "utf8"),
    /customer/,
  );
  await assert.rejects(() =>
    paymentStore({ ...config, dataKey: "cd".repeat(32) }, f.directory).get(
      "example",
    ),
  );
  await assert.rejects(() => f.store.get("../secret"));
});
test("concurrent and repeated checkout creates at most one Razorpay order", async (t) => {
  const f = await setup(t);
  const results = await Promise.allSettled(
    Array.from({ length: 8 }, () => f.service.create(payload(), "owner")),
  );
  assert(results.some((r) => r.status === "fulfilled"));
  assert.equal(f.posts(), 1);
  assert.equal(
    (await f.service.create(payload(), "owner")).orderId,
    "order_fixture",
  );
  assert.equal(f.posts(), 1);
});
test("uncertain Orders POST is not automatically retried", async (t) => {
  const f = await setup(t);
  let calls = 0;
  const service = paymentService({
    config,
    store: f.store,
    api: async (path) => {
      if (path.startsWith("orders?")) return { items: [] };
      calls++;
      throw Error("timeout after provider accepted order");
    },
  });
  await assert.rejects(() => service.create(payload(), "owner"), /timeout/);
  await assert.rejects(() => service.create(payload(), "owner"), /pending/);
  assert.equal(calls, 1);
});

test("a lost order-create response recovers the same provider order by receipt", async (t) => {
  const f = await setup(t);
  let lost = false;
  const service = paymentService({
    config,
    store: f.store,
    api: async (path, body) => {
      const result = await f.api(path, body);
      if (path === "orders" && !lost) {
        lost = true;
        throw Error("lost response");
      }
      return result;
    },
  });
  await assert.rejects(
    () => service.create(payload(), "owner"),
    /lost response/,
  );
  assert.equal(
    (await service.create(payload(), "owner")).orderId,
    "order_fixture",
  );
  assert.equal(f.posts(), 1);
});
test("verification binds server order, signature, owner, amount and currency", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  f.setPayment();
  await assert.rejects(
    () => f.service.verify(verification(), "other"),
    /signed-in account/,
  );
  await assert.rejects(
    () =>
      f.service.verify(
        { ...verification(), razorpay_order_id: "order_other" },
        "owner",
      ),
    /signature/,
  );
  await assert.rejects(
    () =>
      f.service.verify(
        { ...verification(), razorpay_signature: "bad" },
        "owner",
      ),
    /signature/,
  );
  for (const extra of [
    { amount: 1 },
    { currency: "USD" },
    { order_id: "order_other" },
  ]) {
    f.setPayment("captured", extra);
    await assert.rejects(
      () => f.service.verify(verification(), "owner"),
      /match/,
    );
    assert.equal(await f.store.get("paid-order_fixture"), null);
  }
  f.setPayment();
  assert.equal(
    (await f.service.verify(verification(), "owner")).status,
    "paid",
  );
  assert.equal((await f.store.get("paid-order_fixture")).mode, "test");
});
test("verified and recovered payments share the saved invoice reference", async (t) => {
  const f = await setup(t);
  const receipt = {
    id: "8cfecb6e-ce64-4b8c-8fa9-97d212743184",
    paidAt: new Date("2026-12-18T15:57:00Z"),
    itemCount: 1,
  };
  let status = "paid";
  const service = paymentService({
    config,
    api: f.api,
    store: f.store,
    onReconciled: async () => ({ status, ...receipt }),
  });
  await service.create(payload(), "owner");
  f.setPayment();
  const verified = await service.verify(verification(), "owner");
  assert.deepEqual(verified.receipt, receipt);
  assert.equal(verified.amount, 29382);
  assert.deepEqual(await service.status("order_fixture", "owner"), verified);
  status = "refunded";
  const refunded = await service.status("order_fixture", "owner");
  assert.equal(refunded.status, "refunded");
  assert.equal(refunded.receipt, undefined);
});
test("authorization alone and inconsistent order states never confirm payment", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  f.setPayment("authorized");
  assert.equal(
    (await f.service.verify(verification(), "owner")).status,
    "pending",
  );
  assert.equal(await f.store.get("paid-order_fixture"), null);
  f.setPayment();
  f.mutateOrder({ amount_paid: 100, amount_due: 29282 });
  assert.equal(
    (await f.service.status("order_fixture", "owner")).status,
    "pending",
  );
  assert.equal(await f.store.get("paid-order_fixture"), null);
});
test("lost callbacks recover, failed retries reuse orders, refunds are not paid", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  f.setPayment("failed");
  assert.equal((await f.service.create(payload(), "owner")).status, "failed");
  assert.equal(f.posts(), 1);
  f.setPayment();
  assert.equal(
    (await f.service.status("order_fixture", "owner")).status,
    "paid",
  );
  f.setPayment("refunded", { captured: true, amount_refunded: 29382 });
  assert.equal(
    (await f.service.status("order_fixture", "owner")).status,
    "refunded",
  );
});
test("reconciliation rejects foreign, malformed and duplicate payments before changing state", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  f.setPayment();
  const payment = await f.api("payments/pay_fixture");
  for (const items of [
    null,
    {},
    [null],
    [payment, payment],
    [{ ...payment, order_id: "order_foreign", amount_refunded: 100 }],
    [{ ...payment, currency: "USD", status: "failed" }],
    [{ ...payment, amount: "29382" }],
    [{ ...payment, amount_refunded: -1 }],
    [{ ...payment, amount_refunded: payment.amount + 1 }],
    [{ ...payment, captured: "true" }],
    [{ ...payment, status: "unrecognized" }],
    [{ ...payment, id: ["pay_fixture"] }],
  ]) {
    const observed = [];
    const service = paymentService({
      config,
      store: f.store,
      api: (path, body) =>
        path === "orders/order_fixture/payments"
          ? { items }
          : f.api(path, body),
      onReconciled: async (...args) => observed.push(args),
    });
    await assert.rejects(service.status("order_fixture", "owner"));
    assert.deepEqual(observed, []);
    assert.equal(await f.store.get("paid-order_fixture"), null);
  }
});
test("invalid order states and coercible identifiers cannot reach payment decisions", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  const observed = [];
  let calls = 0;
  const service = paymentService({
    config,
    store: f.store,
    api: (...args) => {
      calls++;
      return f.api(...args);
    },
    onReconciled: async (...args) => observed.push(args),
  });
  for (const id of [null, 1, ["order_fixture"], {}])
    await assert.rejects(service.status(id, "owner"), { status: 400 });
  await assert.rejects(
    service.verify(
      { ...verification(), razorpay_payment_id: ["pay_fixture"] },
      "owner",
    ),
    { status: 400 },
  );
  assert.equal(calls, 0);
  for (const change of [
    { status: null },
    { status: "unrecognized" },
    { amount_paid: "29382" },
    { amount_due: -1 },
  ]) {
    f.mutateOrder({ status: "created", amount_paid: 0, amount_due: 29382 });
    f.mutateOrder(change);
    await assert.rejects(service.status("order_fixture", "owner"), {
      status: 502,
    });
  }
  assert.deepEqual(observed, []);
  assert.equal(await f.store.get("paid-order_fixture"), null);
});
test("webhooks authenticate original bytes, deduplicate and reconcile late failure events", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  f.setPayment();
  const raw = Buffer.from(
    JSON.stringify(
      {
        event: "payment.failed",
        payload: { payment: { entity: { order_id: "order_fixture" } } },
      },
      null,
      2,
    ),
  );
  const signature = sign(raw, config.webhookSecrets[0]);
  await assert.rejects(
    () => f.service.webhook(raw, "0".repeat(64), "event1"),
    /signature/,
  );
  const corrupt = Buffer.concat([
    Buffer.from('{"event":"payment.captured","name":"'),
    Buffer.from([0xc3]),
    Buffer.from('"}'),
  ]);
  await assert.rejects(
    () =>
      f.service.webhook(
        corrupt,
        sign(corrupt, config.webhookSecrets[0]),
        "corrupt-event",
      ),
    /Invalid event/,
  );
  assert.equal(await f.store.get("event-corrupt-event"), null);
  await assert.rejects(
    () =>
      f.service.webhook(
        Buffer.from(JSON.stringify(JSON.parse(raw))),
        signature,
        "event1",
      ),
    /signature/,
  );
  await f.service.webhook(raw, signature, "event1");
  assert.equal((await f.store.get("event-event1")).result.status, "paid");
  const original = await f.store.get("event-event1");
  await f.service.webhook(raw, signature, "event1");
  assert.deepEqual(await f.store.get("event-event1"), original);
  await f.service.webhook(raw, sign(raw, "old-webhook"), "event2");
  assert(await f.store.get("event-event2"));
});
test("provider failures are sanitized; HMAC validation handles malformed input", async () => {
  assert.equal(validSignature("message", "x", "key"), false);
  assert.equal(validSignature("message", sign("message"), config.secret), true);
  const api = razorpayClient(
    config,
    async () => new Response("sensitive-provider-detail", { status: 400 }),
  );
  await assert.rejects(
    () => api("orders"),
    (error) => !error.message.includes("sensitive-provider-detail"),
  );
});
test("webhook reconciliation failures remain retryable and concurrent replay preserves one durable event", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  f.setPayment();
  let fail = true;
  const service = paymentService({
    config,
    store: f.store,
    api: f.api,
    onReconciled: async () => {
      if (fail) throw new Error("transient database failure");
    },
  });
  const raw = Buffer.from(
    JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { order_id: "order_fixture" } } },
    }),
  );
  const signature = sign(raw, config.webhookSecrets[0]);
  await assert.rejects(
    service.webhook(raw, signature, "retryable"),
    /transient/,
  );
  assert.equal(await f.store.get("event-retryable"), null);
  fail = false;
  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      service.webhook(raw, signature, "retryable"),
    ),
  );
  assert(results.every((result) => result.received === true));
  const event = await f.store.get("event-retryable");
  assert.equal(event.result.status, "paid");
  await service.webhook(raw, signature, "retryable");
  assert.deepEqual(await f.store.get("event-retryable"), event);
});
test("signed webhook envelopes reject invalid shapes before claiming an event", async (t) => {
  const f = await setup(t);
  for (const [index, value] of [
    null,
    [],
    true,
    1,
    "private-event-data",
    {},
    { event: null },
    { event: [] },
    { event: "" },
    { event: "a".repeat(101) },
    ...[null, [], true, 1, "private-payload"].map((payload) => ({
      event: "payment.captured",
      payload,
    })),
  ].entries()) {
    const raw = Buffer.from(JSON.stringify(value));
    const id = `invalid-shape-${index}`;
    await assert.rejects(
      f.service.webhook(raw, sign(raw, config.webhookSecrets[0]), id),
      { status: 400, message: "Invalid event." },
    );
    assert.equal(await f.store.get(`event-${id}`), null);
  }
  await f.store.insert("event-existing", { processedAt: "fixture" });
  const invalidReplay = Buffer.from(
    JSON.stringify({ event: "payment.captured", payload: [] }),
  );
  await assert.rejects(
    f.service.webhook(
      invalidReplay,
      sign(invalidReplay, config.webhookSecrets[0]),
      "existing",
    ),
    { status: 400, message: "Invalid event." },
  );
  assert.deepEqual(await f.store.get("event-existing"), {
    processedAt: "fixture",
  });
  const raw = Buffer.from(JSON.stringify({ event: "unsubscribed.event" }));
  assert.deepEqual(
    await f.service.webhook(
      raw,
      sign(raw, config.webhookSecrets[0]),
      "unsupported-event",
    ),
    { received: true },
  );
  assert.equal(await f.store.get("event-unsupported-event"), null);
  assert.equal(f.posts(), 0);
});
test("HTTP guards reject cross-origin requests and oversized bodies", async () => {
  assert.doesNotThrow(() =>
    sameOrigin(
      new Request("http://localhost:5175/api/payments/orders/", {
        headers: { origin: "http://127.0.0.1:5175", host: "127.0.0.1:5175" },
      }),
    ),
  );
  assert.throws(
    () =>
      sameOrigin(
        new Request("https://example.com/api/payments/orders/", {
          headers: { origin: "https://evil.example" },
        }),
      ),
    /website/,
  );
  assert.doesNotThrow(() =>
    sameOrigin(
      new Request("https://example.com/api/payments/orders/", {
        headers: { origin: "https://example.com" },
      }),
    ),
  );
  await assert.rejects(
    () =>
      readBody(
        new Request("https://example.com", { method: "POST", body: "12345" }),
        4,
      ),
    /large/,
  );
});

test("operator recovery repairs partial persistence without another provider POST", async (t) => {
  for (const stage of ["provider", "order", "request", "database"]) {
    const f = await setup(t);
    let failed = false;
    let fingerprint;
    const store = {
      get: (key) => f.store.get(key),
      async insert(key, value) {
        if (key.startsWith("claim-")) fingerprint = key.slice(6);
        const inserted = await f.store.insert(key, value);
        if (
          !failed &&
          ((stage === "order" && key.startsWith("order_")) ||
            (stage === "request" && key.startsWith("request-")))
        ) {
          failed = true;
          throw Error("Injected lost storage acknowledgement");
        }
        return inserted;
      },
    };
    const api = async (path, body) => {
      const result = await f.api(path, body);
      if (!failed && stage === "provider" && body) {
        failed = true;
        throw Error("Injected lost provider acknowledgement");
      }
      return result;
    };
    const initial = paymentService({
      config,
      store,
      api,
      onOrder: async () => {
        if (stage === "database" && !failed) {
          failed = true;
          throw Error("Injected database outage");
        }
      },
    });
    await assert.rejects(initial.create(payload(), "owner"), /Injected/);
    assert.equal(f.posts(), 1);
    const recovered = await Promise.all(
      Array.from({ length: 4 }, () =>
        paymentService({ config, store: f.store, api: f.api }).recoverClaim(
          fingerprint,
          "owner",
        ),
      ),
    );
    assert(recovered.every((order) => order.orderId === "order_fixture"));
    assert.equal(f.posts(), 1);
    assert.equal(
      (await f.store.get(`request-${fingerprint}`)).orderId,
      "order_fixture",
    );
    await assert.rejects(f.service.recoverClaim(fingerprint, "foreign"), {
      status: 404,
    });
    assert.equal(f.posts(), 1);
  }
});

test("operator recovery refuses absent, ambiguous and corrupted claims without creating orders", async (t) => {
  const f = await setup(t);
  let fingerprint;
  const service = paymentService({
    config,
    store: {
      get: (key) => f.store.get(key),
      async insert(key, value) {
        const result = await f.store.insert(key, value);
        if (key.startsWith("claim-")) {
          fingerprint = key.slice(6);
          throw Error("Stopped before provider request");
        }
        return result;
      },
    },
    api: f.api,
  });
  await assert.rejects(service.create(payload(), "owner"), /Stopped/);
  await assert.rejects(f.service.recoverClaim(fingerprint, "owner"), {
    status: 409,
  });
  for (const invalid of ["", "../claim", "a".repeat(63), null])
    await assert.rejects(f.service.recoverClaim(invalid, "owner"), {
      status: 400,
    });
  await assert.rejects(f.service.recoverClaim("0".repeat(64), "owner"), {
    status: 404,
  });
  const claim = await f.store.get(`claim-${fingerprint}`);
  const broken = paymentService({
    config,
    store: { ...f.store, get: async () => ({ ...claim, receipt: "changed" }) },
    api: async () => {
      throw Error("Must reject before provider access");
    },
  });
  await assert.rejects(broken.recoverClaim(fingerprint, "owner"), {
    status: 503,
  });
  const ambiguous = paymentService({
    config,
    store: f.store,
    api: async () => ({
      items: [{ receipt: claim.receipt }, { receipt: claim.receipt }],
    }),
  });
  await assert.rejects(ambiguous.recoverClaim(fingerprint, "owner"), {
    status: 409,
  });
  assert.equal(f.posts(), 0);
  assert.deepEqual(await f.store.get(`claim-${fingerprint}`), claim);
});

test("concurrent persistence cannot attach a provider ID already owned by different content", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  const before = await f.store.get("order_fixture");
  const changed = payload();
  changed.items[0].basic.people = ["Different", "Content"];
  await assert.rejects(f.service.create(changed, "owner"), { status: 409 });
  assert.deepEqual(await f.store.get("order_fixture"), before);
});

function stuckClaimFixture(f, { failures = Infinity, matches } = {}) {
  let time = Date.parse("2026-12-13T10:00:00Z");
  let posts = 0;
  const service = paymentService({
    config,
    store: f.store,
    now: () => time,
    api: async (path, body) => {
      if (matches && path.startsWith("orders?receipt="))
        return {
          items: matches(
            decodeURIComponent(path.split("receipt=")[1].split("&")[0]),
          ),
        };
      if (path === "orders") {
        posts++;
        if (posts <= failures) throw Error("provider rejected order");
      }
      return f.api(path, body);
    },
  });
  return {
    service,
    posts: () => posts,
    advance: (ms) => (time += ms),
  };
}

test("a rejected order creation is re-attempted once after the grace period", async (t) => {
  const f = await setup(t);
  const s = stuckClaimFixture(f, { failures: 1 });
  await assert.rejects(() => s.service.create(payload(), "owner"), /rejected/);
  // Immediate retries stay pending: the first POST may still be in flight.
  await assert.rejects(() => s.service.create(payload(), "owner"), /pending/);
  assert.equal(s.posts(), 1);
  s.advance(2 * 60 * 1000);
  const order = await s.service.create(payload(), "owner");
  assert.equal(order.orderId, "order_fixture");
  assert.equal(s.posts(), 2);
  // The recovered order is persisted: repeating checkout reuses it.
  assert.equal(
    (await s.service.create(payload(), "owner")).orderId,
    "order_fixture",
  );
  assert.equal(s.posts(), 2);
});

test("concurrent retries after the grace period create at most one order", async (t) => {
  const f = await setup(t);
  const s = stuckClaimFixture(f, { failures: 1 });
  await assert.rejects(() => s.service.create(payload(), "owner"));
  s.advance(3 * 60 * 1000);
  const results = await Promise.allSettled(
    Array.from({ length: 8 }, () => s.service.create(payload(), "owner")),
  );
  assert(results.some((r) => r.status === "fulfilled"));
  assert.equal(s.posts(), 2);
});

test("an order Razorpay accepted is recovered by receipt, never created again", async (t) => {
  const f = await setup(t);
  let lost = false;
  const service = paymentService({
    config,
    store: f.store,
    now: () => Date.parse("2026-12-13T10:00:00Z") + (lost ? 600000 : 0),
    api: async (path, body) => {
      const result = await f.api(path, body);
      if (path === "orders" && !lost) {
        lost = true;
        throw Error("lost response");
      }
      return result;
    },
  });
  await assert.rejects(() => service.create(payload(), "owner"), /lost/);
  assert.equal(
    (await service.create(payload(), "owner")).orderId,
    "order_fixture",
  );
  assert.equal(f.posts(), 1);
});

test("creation attempts are bounded and ambiguous receipts never create", async (t) => {
  const f = await setup(t);
  const s = stuckClaimFixture(f);
  await assert.rejects(() => s.service.create(payload(), "owner"));
  for (let i = 0; i < 5; i++) {
    s.advance(5 * 60 * 1000);
    await assert.rejects(() => s.service.create(payload(), "owner"));
  }
  assert.equal(s.posts(), 3);
  await assert.rejects(() => s.service.create(payload(), "owner"), /pending/);

  const g = await setup(t);
  const a = stuckClaimFixture(g, {
    failures: 1,
    matches: (receipt) => [{ receipt }, { receipt }],
  });
  await assert.rejects(() => a.service.create(payload(), "owner"));
  a.advance(10 * 60 * 1000);
  await assert.rejects(() => a.service.create(payload(), "owner"), /pending/);
  assert.equal(a.posts(), 1);
});

test("delayed authorization, capture and partial refunds never look like a full refund", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  f.setPayment("failed", { error_source: "bank" });
  assert.equal(
    (await f.service.status("order_fixture", "owner")).declined,
    true,
  );
  f.setPayment("authorized");
  assert.equal((await f.service.recheck("order_fixture")).status, "pending");
  f.setPayment();
  assert.equal((await f.service.recheck("order_fixture")).status, "paid");
  f.setPayment("captured", { amount_refunded: 1000 });
  const result = await f.service.recheck("order_fixture");
  assert.equal(result.status, "paid");
  assert.equal(result.refundedAmount, 1000);
});

test("automatic reversal without capture never creates a purchase or a paid receipt", async (t) => {
  const f = await setup(t);
  await f.service.create(payload(), "owner");
  f.setPayment("refunded", { amount_refunded: 29382, captured: false });
  const result = await f.service.status("order_fixture", "owner");
  assert.equal(result.status, "failed");
  assert.equal(await f.store.get("paid-order_fixture"), null);
});
