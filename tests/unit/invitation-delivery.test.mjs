import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { invitationEmail } from "../../src/server/delivery/email.js";
import { createResendSender } from "../../src/server/delivery/resend.js";
import {
  prepareInvitationDelivery,
  resolveDeliveryDocument,
  orderedPages,
  deliverOrder,
} from "../../src/server/delivery/prepare.js";
import { importedContent } from "../../src/features/personalization/imported-template.js";

const product = { id: 1, template: "invitation-0001", name: "Silk & Temple" };
const item = () => ({
  id: "cart-one",
  design: 1,
  origin: "basic",
  basic: importedContent(),
});
const order = () => ({
  id: "order-one",
  number: "VI-001",
  paymentStatus: "paid",
  customer: { name: "Sample customer", email: "owner@example.com" },
  items: [item()],
});
const siteURL = "https://vizhainvite.netlify.app/";
const png = await sharp({
  create: { width: 1440, height: 1920, channels: 3, background: "white" },
})
  .png()
  .toBuffer();
const render = async (doc) =>
  orderedPages(doc).map((p) => ({
    pageId: p.pageId,
    width: 1440,
    height: 1920,
    png,
  }));
const prepare = (o, i) =>
  prepareInvitationDelivery({ order: o, item: i, product, render, siteURL });

test("one invitation email includes every page as an ordered PNG attachment", async () => {
  const delivery = await prepare(order(), item());
  assert.equal(delivery.message.attachments.length, 2);
  assert.deepEqual(
    delivery.pages.map((p) => p.filename),
    ["silk-temple-page-01.png", "silk-temple-page-02.png"],
  );
  assert(delivery.message.html.includes("2 pages"));
  assert(!delivery.message.html.includes("Download your invitation")); // No dead button without storage.
  assert.equal(delivery.message.to, "owner@example.com");
});

test("delivery retains personalized text and studio edits, regardless of the selected page", async () => {
  const basic = item();
  basic.basic.templateValues["p1-layer-14"] = "கார்த்திகேயன்";
  const document = resolveDeliveryDocument(basic, product);
  assert.equal(
    document.layers.find((l) => l.id === "p1-layer-14").text,
    "கார்த்திகேயன்",
  );
  // A frozen purchase document wins over later quick-editor changes.
  const frozen = { ...basic, document };
  frozen.basic.templateValues["p1-layer-14"] = "Changed after purchase";
  assert.equal(
    resolveDeliveryDocument(frozen, product).layers.find(
      (l) => l.id === "p1-layer-14",
    ).text,
    "கார்த்திகேயன்",
  );
  const { pages, ...cover } = document;
  const third = {
    ...structuredClone(cover),
    pageId: "third-page",
    pageOrder: 2,
    pageName: "Third page",
  };
  const studio = {
    ...basic,
    origin: "studio",
    document: { ...pages[0], pages: [third, cover] },
  };
  const delivery = await prepare(order(), studio);
  assert.equal(delivery.pages.length, 3);
  const sorted = orderedPages(resolveDeliveryDocument(studio, product));
  assert.equal(sorted[0].pageId, cover.pageId);
  assert.equal(sorted[2].pageId, "third-page");
});

test("missing, reordered, invalid, or low-resolution rendered pages stop sending", async () => {
  const options = { order: order(), item: item(), product, siteURL };
  await assert.rejects(
    prepareInvitationDelivery({ ...options, render: async () => [] }),
    /Not all/,
  );
  await assert.rejects(
    prepareInvitationDelivery({
      ...options,
      render: async (doc) => (await render(doc)).reverse(),
    }),
    /out of order/,
  );
  await assert.rejects(
    prepareInvitationDelivery({
      ...options,
      render: async (doc) =>
        (await render(doc)).map((p) => ({ ...p, png: Buffer.from("broken") })),
    }),
    /not a PNG/,
  );
  await assert.rejects(
    prepareInvitationDelivery({
      ...options,
      render: async (doc) =>
        (await render(doc)).map((p) => ({ ...p, width: 10 })),
    }),
    /resolution/,
  );
  assert.throws(
    () =>
      resolveDeliveryDocument(
        { ...item(), origin: "studio", document: null },
        product,
      ),
    /snapshot/,
  );
});

test("large files require download storage instead of dropping pages", async () => {
  const huge = Buffer.concat([png, Buffer.alloc(8 * 1024 * 1024)]);
  const renderLarge = async (doc) =>
    (await render(doc)).map((p) => ({ ...p, png: huge }));
  const options = {
    order: order(),
    item: item(),
    product,
    siteURL,
    render: renderLarge,
  };
  await assert.rejects(
    prepareInvitationDelivery(options),
    /private download storage/,
  );
  const result = await prepareInvitationDelivery({
    ...options,
    downloadURL: "https://downloads.example.com/private-signed-token",
  });
  assert.equal(result.pages.length, 2);
  assert.equal(result.message.attachments.length, 0);
  assert(result.message.html.includes("Download your invitation"));
});

test("email escapes customer content and rejects unsafe download links", () => {
  const options = {
    customerName: '<img src=x onerror="bad">',
    orderNumber: "123",
    invitationName: "<script>bad</script>",
    pages: [{ filename: "page-01.png", width: 1440, height: 1920 }],
    siteURL,
  };
  const email = invitationEmail(options);
  assert(!email.html.includes("<script>"));
  assert(email.html.includes("&lt;img"));
  assert.throws(
    () => invitationEmail({ ...options, downloadURL: "javascript:alert(1)" }),
    /HTTPS/,
  );
});

function ledger() {
  const jobs = new Map();
  return {
    jobs,
    async claim(orderId, itemId) {
      const key = `${orderId}/${itemId}`;
      if (jobs.has(key)) return null;
      jobs.set(key, { status: "claimed" });
      return key;
    },
    async prepared(key, payload) {
      jobs.set(key, { status: "prepared", payload });
    },
    async accepted(key, id) {
      jobs.set(key, { status: "accepted", id });
    },
    async failed(key, status) {
      jobs.set(key, { status });
    },
  };
}

test("three cart invitations send three distinct emails; repeated fulfillment does not re-send", async () => {
  const paid = order();
  paid.items = [1, 2, 3].map((n) => ({ ...item(), id: `cart-${n}` }));
  const store = ledger(),
    messages = [];
  const deps = {
    orders: { getPaidOrder: async () => paid },
    ledger: store,
    prepare,
    send: async (message, key) => {
      messages.push({ message, key });
      return { id: `email-${messages.length}` };
    },
  };
  const result = await deliverOrder(paid.id, deps);
  assert.equal(result.filter((r) => r.status === "accepted").length, 3);
  assert.equal(new Set(messages.map((m) => m.key)).size, 3);
  assert(messages.every((m) => m.message.attachments.length === 2));
  await deliverOrder(paid.id, deps);
  assert.equal(messages.length, 3);
  paid.paymentStatus = "pending";
  await assert.rejects(deliverOrder(paid.id, deps), /verified paid order/);
});

test("an uncertain send is held for reconciliation and does not block other invitations", async () => {
  const paid = order();
  paid.items.push({ ...item(), id: "cart-two" });
  const store = ledger();
  let calls = 0;
  const result = await deliverOrder(paid.id, {
    orders: { getPaidOrder: async () => paid },
    ledger: store,
    prepare,
    send: async () => {
      if (++calls === 1) throw Error("timeout");
      return { id: "email-two" };
    },
  });
  assert.deepEqual(
    result.map((r) => r.status),
    ["needs-reconciliation", "accepted"],
  );
  assert.equal(
    store.jobs.get("order-one/cart-one").status,
    "needs-reconciliation",
  );
});

test("Resend defaults to test-only sending and keeps keys on the server", async () => {
  let calls = 0;
  const env = {
    RESEND_API_KEY: "test-secret",
    RESEND_TEST_EMAIL: "owner@example.com",
  };
  const send = createResendSender(env, async (url, init) => {
    calls++;
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(init.headers["Idempotency-Key"], "test-key");
    const body = JSON.parse(init.body);
    assert.equal(body.from, "Vizha Invites <onboarding@resend.dev>");
    assert.deepEqual(body.to, ["owner@example.com"]);
    return new Response(JSON.stringify({ id: "email-123" }), { status: 200 });
  });
  const message = (await prepare(order(), item())).message;
  assert.equal((await send(message, "test-key")).status, "accepted");
  await assert.rejects(
    send({ ...message, to: "customer@example.com" }, "test-key"),
    /Test mode/,
  );
  assert.equal(calls, 1);
  assert.throws(
    () => createResendSender({ ...env, EMAIL_DELIVERY_MODE: "live" }),
    /verified-domain/,
  );
  const rejected = createResendSender(
    env,
    async () => new Response("private provider details", { status: 429 }),
  );
  await assert.rejects(
    rejected(message, "test-key"),
    (e) => e.retryable && !e.message.includes("private provider details"),
  );
});
