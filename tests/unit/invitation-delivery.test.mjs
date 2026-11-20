import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { invitationEmail } from "../../src/server/delivery/email.js";
import { createResendSender } from "../../src/server/delivery/resend.js";
import {
  prepareInvitationDelivery,
  resolveDeliveryDocument,
  orderedPages,
} from "../../src/server/delivery/prepare.js";
import { importedContent } from "../../src/features/personalization/imported-template.js";

import { product } from "../fixtures/imported-product.mjs";
import { randomBytes, createHash } from "node:crypto";
import { publishDeliveryDownload } from "../../scripts/lib/publish-delivery.mjs";
import { spawnSync } from "node:child_process";
const item = () => ({
  id: "cart-one",
  design: 1,
  origin: "basic",
  basic: importedContent(product),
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

test("an oversized real two-page PNG delivery is published without changing any image byte", async () => {
  const image = await sharp(randomBytes(1440 * 1920 * 3), {
    raw: { width: 1440, height: 1920, channels: 3 },
  })
    .png()
    .toBuffer();
  const purchased = { ...item(), id: "12345678-1234-1234-1234-123456789012" };
  let published = 0;
  const storage = {
    async publish(id, archive, fingerprint) {
      published++;
      assert.equal(id, purchased.id);
      assert.match(fingerprint, /^[a-f0-9]{64}$/);
      const chunks = [];
      for await (const chunk of archive.open()) chunks.push(chunk);
      const zip = Buffer.concat(chunks);
      assert.equal(zip.length, archive.bytes);
      const verified = spawnSync(
        "python3",
        [
          "-c",
          [
            "import sys,io,zipfile,json,hashlib",
            "z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))",
            "assert z.testzip() is None",
            "print(json.dumps([hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist()]))",
          ].join("\n"),
        ],
        { input: zip, encoding: "utf8" },
      );
      assert.equal(verified.status, 0, verified.stderr);
      const hash = createHash("sha256").update(image).digest("hex");
      assert.deepEqual(JSON.parse(verified.stdout), [hash, hash]);
      return { expiresAt: "2026-12-20T00:00:00.000Z", bytes: archive.bytes };
    },
  };
  const result = await prepareInvitationDelivery({
    order: order(),
    item: purchased,
    product,
    siteURL,
    render: async (doc) =>
      (await render(doc)).map((p) => ({ ...p, png: image })),
    publishDownload: (pages) =>
      publishDeliveryDownload({
        itemId: purchased.id,
        pages,
        siteURL: new URL(siteURL).origin,
        storage,
      }),
  });
  assert.equal(published, 1);
  assert.equal(result.message.attachments.length, 0);
  assert.equal(result.pages.length, 2);
  assert(
    result.message.text.includes(`/downloads/invitations/${purchased.id}/`),
  );
  assert(result.message.text.includes("2026-12-20"));
  assert(!result.message.text.includes("X-Amz"));
  const failure = {
    ...storage,
    publish: async () => {
      throw Error("Storage unavailable");
    },
  };
  await assert.rejects(
    prepareInvitationDelivery({
      order: order(),
      item: purchased,
      product,
      siteURL,
      render: async (doc) =>
        (await render(doc)).map((p) => ({ ...p, png: image })),
      publishDownload: (pages) =>
        publishDeliveryDownload({
          itemId: purchased.id,
          pages,
          siteURL: new URL(siteURL).origin,
          storage: failure,
        }),
    }),
    /Storage unavailable/,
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

test("delivery cancellation reaches the provider request and stops stalled acknowledgements", async () => {
  const env = {
    RESEND_API_KEY: "test-secret",
    RESEND_TEST_EMAIL: "owner@example.com",
  };
  const message = (await prepare(order(), item())).message;
  const cancelled = AbortSignal.abort();
  let calls = 0;
  const send = createResendSender(env, async () => {
    calls++;
    throw Error("Unexpected request");
  });
  await assert.rejects(send(message, "job/one", cancelled));
  assert.equal(calls, 0);
  for (const phase of ["request", "body"]) {
    const controller = new AbortController();
    let entered;
    const started = new Promise((resolve) => {
      entered = resolve;
    });
    let observedSignal;
    let streamCancelled = false;
    const sender = createResendSender(env, async (_url, init) => {
      observedSignal = init.signal;
      if (phase === "request")
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener(
            "abort",
            () => reject(Error("Aborted")),
            { once: true },
          );
          entered();
        });
      return new Response(
        new ReadableStream({
          pull() {
            entered();
            return new Promise(() => {});
          },
          cancel() {
            streamCancelled = true;
          },
        }),
      );
    });
    const pending = sender(message, "job/one", controller.signal);
    const rejection = assert.rejects(pending);
    await started;
    controller.abort();
    await rejection;
    assert.equal(observedSignal.aborted, true);
    if (phase === "body") assert.equal(streamCancelled, true);
  }
});

test("delivery acknowledgements are bounded and invalid provider data stays private", async () => {
  const env = {
    RESEND_API_KEY: "test-secret",
    RESEND_TEST_EMAIL: "owner@example.com",
  };
  const message = (await prepare(order(), item())).message;
  for (const body of [
    "private customer details",
    '"private customer details"',
    "null",
    JSON.stringify({ id: "private\ncustomer details" }),
    JSON.stringify({ id: "x".repeat(129) }),
    JSON.stringify({ id: "valid", extra: "x".repeat(65536) }),
  ]) {
    const sender = createResendSender(env, async () => new Response(body));
    await assert.rejects(sender(message, "job/one"), (error) => {
      assert(!error.message.includes("private customer"));
      return /Email provider/.test(error.message);
    });
  }
  let calls = 0;
  const sender = createResendSender(env, async () => {
    calls++;
    return Response.json({ id: "valid" });
  });
  await assert.rejects(sender(message, "invalid\r\nkey"));
  assert.equal(calls, 0);
});
