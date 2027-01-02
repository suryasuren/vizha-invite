import sharp from "sharp";
import assert from "node:assert/strict";
import { generatedTestDatabase } from "../../scripts/testing/isolated-test-database.ts";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { backendConfig } from "../../src/server/environment.ts";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool.ts";
import { commerceHooks } from "../../src/server/commerce/orders.ts";
import { processDeliveryJob } from "../../src/server/delivery/worker.ts";
import { deliveryPayloadStore } from "../../src/server/delivery/payload-store.js";
import { prepareInvitationDelivery } from "../../src/server/delivery/prepare.js";
import { createResendSender } from "../../src/server/delivery/resend.js";
import { renderDelivery } from "../../scripts/lib/render-delivery.mjs";

const config = backendConfig();
const database = new URL(config.databaseURL);
assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.port, "55432");
assert(generatedTestDatabase(config.databaseURL, config.databaseId));
const pool = createPool(config);
const directory = await mkdtemp(join(tmpdir(), "vizha-worker-rehearsal-"));
const userId = randomUUID();
const settings = {
  environment: "staging",
  storage: "local",
  dataKey: randomBytes(32).toString("hex"),
};
const payloads = deliveryPayloadStore(settings, directory);
const recipient = `worker-${userId}@example.com`;
const captured = [];
let browser;
let preparations = 0;
let report = { status: "FAIL" };
try {
  await assertDatabaseIdentity(pool, config);
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM delivery_jobs WHERE state IN ('queued','leased','sending')",
      )
    ).rows[0].n,
    0,
    "rehearsal requires an idle isolated test queue",
  );
  await pool.query(
    'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
    [userId, "Worker rehearsal", recipient],
  );
  const document = JSON.parse(
    await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
  );
  const record = {
    userId,
    orderId: `order_${randomUUID()}`,
    receipt: `rehearsal_${randomUUID()}`,
    mode: "live",
    currency: "INR",
    totals: { subtotal: 74700, discount: 0, tax: 0, total: 74700 },
    details: { name: "Worker rehearsal", email: recipient },
    items: Array.from({ length: 3 }, (_, index) => {
      const copy = structuredClone(document);
      copy.layers.find((layer) => layer.id === "p1-layer-14").text =
        `Rehearsal ${index + 1}`;
      return {
        id: randomUUID(),
        design: 1,
        name: "Worker rehearsal",
        language: "ta",
        origin: "studio",
        document: copy,
      };
    }),
  };
  const hooks = commerceHooks(pool);
  await hooks.onOrder(record);
  await hooks.onReconciled(record, {
    status: "paid",
    payment: {
      id: `pay_${randomUUID()}`,
      amount: record.totals.total,
      currency: "INR",
      status: "captured",
    },
  });
  browser = await chromium.launch({ channel: "chrome" });
  const send = createResendSender(
    { RESEND_API_KEY: "captured-only", RESEND_TEST_EMAIL: recipient },
    async (url, init) => {
      assert.equal(url, "https://api.resend.com/emails");
      const body = JSON.parse(init.body);
      assert.deepEqual(body.to, [recipient]);
      assert.deepEqual(
        body.attachments.map((file) => file.content_type),
        ["image/jpeg", "image/jpeg", "application/pdf"],
      );
      const pdf = Buffer.from(body.attachments[2].content, "base64");
      assert.equal(pdf.toString("ascii", 0, 5), "%PDF-");
      assert(pdf.includes(Buffer.from("/Count 2")));
      let previous = -1;
      for (const attachment of body.attachments.slice(0, 2)) {
        const bytes = Buffer.from(attachment.content, "base64");
        const meta = await sharp(bytes).metadata();
        assert.equal(meta.format, "jpeg");
        assert(meta.width >= document.width && meta.height >= document.height);
        const position = pdf.indexOf(bytes);
        assert(position > previous);
        previous = position;
      }
      captured.push({
        key: init.headers["Idempotency-Key"],
        images: body.attachments.map((file) =>
          createHash("sha256").update(file.content).digest("hex"),
        ),
      });
      return Response.json({ id: `captured-${captured.length}` });
    },
  );
  const dependencies = {
    payloads,
    send,
    prepare: async (task, signal) => {
      preparations++;
      return prepareInvitationDelivery({
        ...task,
        siteURL: "https://staging.example.com",
        render: (doc, options) =>
          renderDelivery(browser, doc, { ...options, offline: true, signal }),
      });
    },
  };
  for (let index = 0; index < 3; index++) {
    const result = await processDeliveryJob(pool, dependencies);
    assert.equal(result.status, "accepted");
    const durable = await deliveryPayloadStore(settings, directory).get(
      result.jobId,
    );
    assert.equal(durable.message.to, recipient);
    assert.equal(durable.message.attachments.length, 3);
    const row = (
      await pool.query(
        "SELECT state,payload_sha256 FROM delivery_jobs WHERE id=$1",
        [result.jobId],
      )
    ).rows[0];
    assert.equal(row.state, "accepted");
    assert.equal(
      row.payload_sha256,
      createHash("sha256")
        .update(JSON.stringify(durable.message))
        .digest("hex"),
    );
  }
  assert.equal((await processDeliveryJob(pool, dependencies)).status, "idle");
  assert.equal(preparations, 3);
  assert.equal(captured.length, 3);
  assert.equal(new Set(captured.map((item) => item.key)).size, 3);
  assert.equal(
    new Set(captured.map((item) => item.images[0])).size,
    3,
    "each email must contain its purchased wording",
  );
  const testHooks = commerceHooks(
    pool,
    { ...config, emailAllowlist: [recipient] },
    {
      APP_ENV: "staging",
      RAZORPAY_MODE: "test",
      EMAIL_DELIVERY_MODE: "test",
      STAGING_INVITATION_TEST_DELIVERY: "true",
      STAGING_DELIVERY_TEST_EMAIL: recipient,
    },
  );
  const staging = {
    ...record,
    mode: "test",
    orderId: "order_" + randomUUID(),
    receipt: "test_" + randomUUID(),
    totals: { subtotal: 49800, discount: 0, tax: 0, total: 49800 },
    items: [
      record.items[0],
      { ...record.items[1], origin: "basic", basic: { templateValues: {} } },
    ],
  };
  const capture = () =>
    testHooks.onReconciled(staging, {
      status: "paid",
      payment: {
        id: "pay_" + staging.userId,
        amount: 49800,
        currency: "INR",
        status: "captured",
      },
    });
  await capture();
  await capture();
  assert.equal((await processDeliveryJob(pool, dependencies)).status, "idle");
  const stagingWorker = { ...dependencies, testRecipient: recipient };
  for (let index = 0; index < 2; index++)
    assert.equal(
      (await processDeliveryJob(pool, stagingWorker)).status,
      "accepted",
    );
  assert.equal((await processDeliveryJob(pool, stagingWorker)).status, "idle");
  assert.equal(captured.length, 5);
  assert.equal(new Set(captured.map((item) => item.key)).size, 5);
  report = {
    status: "PASS",
    invitations: 5,
    stagingInvitations: 2,
    originalResolutionPages: 10,
    combinedPDFs: 5,
    privatePayloadsReopened: 3,
    duplicateSends: 0,
    provider: "captured; no email sent",
  };
  console.log(report);
} finally {
  await browser?.close();
  await pool.query(
    "UPDATE delivery_jobs j SET state='cancelled',lease_token=NULL,lease_until=NULL FROM order_items i JOIN orders o ON o.id=i.order_id WHERE j.order_item_id=i.id AND o.user_id=$1 AND j.state IN ('queued','leased','sending')",
    [userId],
  );
  await pool.end();
  await rm(directory, { recursive: true, force: true });
  await writeFile(
    "performance-results/delivery-worker.json",
    JSON.stringify(report, null, 2),
  );
}
