import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { processDeliveryJob as processJob } from "../../src/server/delivery/worker";
import { deliveryPayloadStore } from "../../src/server/delivery/payload-store.js";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  transaction,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { listOrders } from "../../src/server/admin/orders";
import { handleDeliveryWebhook } from "../../src/server/delivery/webhook";
import {
  signedOutcome,
  testSigningSecret,
} from "../../scripts/testing/order-fixture";
import { stagingDeliveryRecipient } from "../../src/server/delivery/staging";
import { prepareVideoDelivery } from "../../src/server/delivery/prepare-video.js";
import { createResendSender } from "../../src/server/delivery/resend.js";
import {
  commerceHooks,
  purchaseHistory,
} from "../../src/server/commerce/orders";
import {
  syncDeliveryJobs,
  claimDeliveryJob,
  beginDeliverySend,
  acceptDeliverySend,
  failDeliveryPreparation,
  recoverExpiredDeliveries,
  deliveryQueueStatus,
} from "../../src/server/delivery/jobs";

test("transactional delivery outbox, lease fencing and ambiguous-send recovery", async (t) => {
  const config = backendConfig();
  const database = new URL(config.databaseURL);
  assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
  assert.equal(database.pathname, "/" + testDatabaseName());
  const pool = createPool(config);
  const payloadDirectory = await mkdtemp(join(tmpdir(), "vizha-delivery-"));
  const payloads = deliveryPayloadStore(
    { environment: "staging", storage: "local", dataKey: "a".repeat(64) },
    payloadDirectory,
  );
  const processDeliveryJob = (
    database: Parameters<typeof processJob>[0],
    dependencies: Omit<Parameters<typeof processJob>[1], "payloads"> & {
      payloads?: Parameters<typeof processJob>[1]["payloads"];
    },
    signal?: AbortSignal,
  ) => processJob(database, { payloads, ...dependencies }, signal);
  const hooks = commerceHooks(pool);
  const cardFiles = () => [
    {
      filename: "fixture.jpg",
      content_type: "image/jpeg",
      content: Buffer.from([255, 216, 255, 217]).toString("base64"),
    },
    {
      filename: "fixture.pdf",
      content_type: "application/pdf",
      content: Buffer.from("%PDF-1.3\n%%EOF").toString("base64"),
    },
  ];
  const userId = randomUUID();
  const digest = "a".repeat(64);
  const document = JSON.parse(
    await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
  );
  async function clearQueue() {
    await pool.query(
      "UPDATE delivery_jobs SET state='cancelled',lease_token=NULL,lease_until=NULL WHERE state IN ('queued','leased','sending')",
    );
  }
  async function order(mode = "live", items = 1) {
    const suffix = randomUUID();
    const record = {
      userId,
      orderId: `order_${suffix}`,
      receipt: `receipt_${suffix}`,
      mode,
      currency: "INR",
      totals: {
        subtotal: 24900 * items,
        discount: 0,
        tax: 0,
        total: 24900 * items,
      },
      details: { name: "Delivery Customer", email: `${userId}@example.com` },
      items: Array.from({ length: items }, () => ({
        id: randomUUID(),
        design: 1,
        name: "Delivery fixture",
        language: "ta",
        origin: "studio",
        document: structuredClone(document),
      })),
    };
    await hooks.onOrder(record);
    const payment = {
      id: `pay_${suffix}`,
      amount: record.totals.total,
      currency: "INR",
      status: "captured",
    };
    return {
      record,
      payment,
      capture: () => hooks.onReconciled(record, { status: "paid", payment }),
      refund: () =>
        hooks.onReconciled(record, {
          status: "refunded",
          payment: {
            ...payment,
            status: "refunded",
            amount_refunded: payment.amount,
          },
        }),
    };
  }
  async function state(id: string) {
    return (await pool.query("SELECT * FROM delivery_jobs WHERE id=$1", [id]))
      .rows[0];
  }
  try {
    await assertDatabaseIdentity(pool, config);
    await pool.query(
      'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [userId, "Delivery Test", `${userId}@example.com`],
    );
    await clearQueue();
    await t.test(
      "staging requires an explicit test environment and a single allowlisted mailbox",
      () => {
        const recipient = "operator@example.com";
        const backend = { ...config, emailAllowlist: [recipient] };
        const env = {
          ...process.env,
          APP_ENV: "staging",
          RAZORPAY_MODE: "test",
          EMAIL_DELIVERY_MODE: "test",
          STAGING_INVITATION_TEST_DELIVERY: undefined,
          STAGING_VIDEO_TEST_DELIVERY: "true",
          STAGING_DELIVERY_TEST_EMAIL: recipient,
        };
        assert.equal(stagingDeliveryRecipient(backend, env), recipient);
        assert.equal(
          stagingDeliveryRecipient(
            { ...backend, environment: "production" },
            env,
          ),
          null,
        );
        for (const override of [
          { APP_ENV: "production" },
          { RAZORPAY_MODE: "live" },
          { EMAIL_DELIVERY_MODE: "live" },
          { STAGING_VIDEO_TEST_DELIVERY: "false" },
          { STAGING_INVITATION_TEST_DELIVERY: "false" },
          { STAGING_DELIVERY_TEST_EMAIL: "wrong@example.com" },
          { STAGING_DELIVERY_TEST_EMAIL: "" },
        ])
          assert.equal(
            stagingDeliveryRecipient(backend, { ...env, ...override }),
            null,
          );
      },
    );

    await t.test(
      "test video capture to encrypted MP4, verified recipient and provider acknowledgement",
      async () => {
        const email = `${userId}@example.com`;
        const testHooks = commerceHooks(
          pool,
          { ...config, emailAllowlist: [email] },
          {
            ...process.env,
            APP_ENV: "staging",
            RAZORPAY_MODE: "test",
            EMAIL_DELIVERY_MODE: "test",
            STAGING_INVITATION_TEST_DELIVERY: "true",
            STAGING_DELIVERY_TEST_EMAIL: email,
          },
        );
        const videoId = randomUUID();
        // Use a real, independent video catalogue entry. Design 1 is a card.
        await pool.query(
          `WITH draft AS (
            INSERT INTO admin_video_drafts(created_by,title,unit_amount,storage_scope,source_sha256,bytes,state,template_key,revision,metadata,proof_id)
            VALUES($1,'Wedding',24900,$2,repeat('c',64),100,'ready','delivery-test',1,
              '{"locale":"en-IN","clip":{"duration":6}}',gen_random_uuid())
            RETURNING *
          )
          INSERT INTO admin_video_publications(id,draft_id,storage_scope,template_key,proof_id,cover_sha256,category_id,reviewed_by,rights_confirmed,published_by,published_at)
          SELECT $3,d.id,d.storage_scope,d.template_key,d.proof_id,repeat('c',64),c.id,$1,true,$1,now()
          FROM draft d CROSS JOIN product_categories c WHERE c.slug='wedding'`,
          [userId, "delivery-" + videoId, videoId],
        );
        await pool.query("SELECT sync_video_product($1)", [videoId]);
        const { legacy_design_id: videoDesign, code: videoCode } = (
          await pool.query(
            "SELECT legacy_design_id,code FROM products WHERE video_publication_id=$1",
            [videoId],
          )
        ).rows[0];
        const oldCode =
          "VZH-V-" + videoId.replaceAll("-", "").slice(0, 16).toUpperCase();
        const video = {
          id: randomUUID(),
          name: "Wedding",
          origin: "video",
          language: "en",
          design: videoDesign,
          fields: { name: "Meera and Anand" },
          videoId,
          fontStyle: "template",
        };
        const makeOrder = async (
          billing = email,
          owner = userId,
          mixed = false,
        ) => {
          const id = randomUUID();
          const items = mixed
            ? [
                { ...structuredClone(video), productCode: oldCode },
                {
                  id: randomUUID(),
                  design: 1,
                  name: "Silk & Temple",
                  origin: "studio",
                  language: "ta",
                  document,
                },
              ]
            : [structuredClone(video)];
          const total = items.length * 24900;
          const record = {
            userId: owner,
            orderId: `order_${id}`,
            receipt: `receipt_${id}`,
            mode: "test",
            currency: "INR",
            totals: { subtotal: total, discount: 0, tax: 0, total },
            details: { name: "Buyer", email: billing },
            items,
          };
          const payment = {
            id: `pay_${id}`,
            amount: total,
            currency: "INR",
            status: "captured",
          };
          await testHooks.onOrder(record);
          return {
            record,
            payment,
            capture: () =>
              testHooks.onReconciled(record, { status: "paid", payment }),
            refund: () =>
              testHooks.onReconciled(record, {
                status: "refunded",
                payment: {
                  ...payment,
                  status: "refunded",
                  amount_refunded: total,
                },
              }),
          };
        };
        const mp4 = Buffer.concat([
          Buffer.alloc(4),
          Buffer.from("ftyp"),
          Buffer.alloc(32),
        ]);
        let renders = 0;
        let sends = 0;
        const keys: string[] = [];
        let response = 429;
        const send = createResendSender(
          {
            EMAIL_DELIVERY_MODE: "test",
            RESEND_TEST_EMAIL: email,
            RESEND_API_KEY: "fixture",
            RESEND_TEST_FROM: "Vizha <invites@staging.example.com>",
          },
          async (_url, options) => {
            sends++;
            const body = JSON.parse(String(options?.body));
            assert.deepEqual(body.to, [email]);
            assert.equal(body.from, "Vizha <invites@staging.example.com>");
            assert.equal(body.attachments.length, 1);
            assert.equal(body.attachments[0].content, mp4.toString("base64"));
            keys.push(new Headers(options?.headers).get("Idempotency-Key")!);
            return Response.json(
              { id: "accepted_video" },
              { status: response },
            );
          },
        );
        const prepare: Parameters<
          typeof processDeliveryJob
        >[1]["prepare"] = async (task) =>
          prepareVideoDelivery({
            ...task,
            render: async (
              id: string,
              fields: object,
              language: string,
              font: string,
            ) => {
              renders++;
              assert.deepEqual(
                [id, fields, language, font],
                [videoId, video.fields, "en", "template"],
              );
              return mp4;
            },
          });
        const stored = deliveryPayloadStore({
          environment: "staging",
          dataKey: "c".repeat(64),
          pool,
        });
        const run = () =>
          processDeliveryJob(pool, {
            testRecipient: email,
            prepare,
            send,
            payloads: stored,
          });
        for (const patch of [{ design: 1 }, { videoId: randomUUID() }]) {
          const invalid = await makeOrder();
          const id = randomUUID();
          const record = {
            ...invalid.record,
            orderId: "order_" + id,
            receipt: "receipt_" + id,
            items: [{ ...video, ...patch, id: randomUUID() }],
          };
          await testHooks.onOrder(record);
          await testHooks.onReconciled(record, {
            status: "paid",
            payment: { ...invalid.payment, id: "pay_" + id },
          });
          assert.equal((await run()).status, "lease-lost");
          assert.equal(renders, 0);
          assert.equal(sends, 0);
          await clearQueue();
        }
        const previous = await makeOrder();
        await hooks.onReconciled(previous.record, {
          status: "paid",
          payment: previous.payment,
        });
        await previous.capture();
        await (await makeOrder("other@example.com")).capture();
        const other = randomUUID();
        await pool.query(
          'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
          [other, "Other", other + "@example.com"],
        );
        await (await makeOrder(email, other)).capture();
        const current = await makeOrder();
        await testHooks.onReconciled(current.record, { status: "pending" });
        await assert.rejects(
          testHooks.onReconciled(current.record, {
            status: "paid",
            payment: { ...current.payment, status: "authorized" },
          }),
        );
        assert.equal((await run()).status, "idle");
        await Promise.all([current.capture(), current.capture()]);
        const firstItem = current.record.items[0];
        assert("fields" in firstItem);
        firstItem.fields.name = "A later edit";
        assert.equal(await claimDeliveryJob(pool), null);
        assert.equal(
          await claimDeliveryJob(pool, 120, "other@example.com"),
          null,
        );
        const results = await Promise.all([run(), run()]);
        assert.deepEqual(results.map((r) => r.status).sort(), [
          "idle",
          "rate-limited",
        ]);
        const jobId = results.find((r) => r.jobId)!.jobId!;
        assert.equal((await state(jobId)).failure_code, "RATE_LIMITED");
        const encrypted = (
          await pool.query(
            "SELECT value FROM object_store WHERE store='invitation-payloads-staging-v1' AND key=$1",
            [jobId],
          )
        ).rows[0].value;
        assert.ok(
          !encrypted.includes(email) &&
            !encrypted.includes(mp4.toString("base64")),
        );
        assert.equal((await run()).status, "idle");
        await pool.query(
          "UPDATE delivery_jobs SET available_at=now() WHERE id=$1",
          [jobId],
        );
        response = 200;
        assert.equal((await run()).status, "accepted");
        assert.equal(
          (await state(jobId)).provider_message_id,
          "accepted_video",
        );
        assert.deepEqual(keys, [
          `invitation-job/${jobId}`,
          `invitation-job/${jobId}`,
        ]);
        assert.equal(renders, 1);
        await current.capture();
        assert.equal((await run()).status, "idle");
        const history = await purchaseHistory(pool, userId, 1, {
          q: current.record.orderId,
        });
        assert.equal(
          history.orders[0].items.filter(
            (i: { videoDelivery?: string }) => i.videoDelivery === "accepted",
          ).length,
          1,
        );
        const cancelled = await makeOrder();
        await cancelled.capture();
        assert.equal(
          (
            await processDeliveryJob(pool, {
              testRecipient: email,
              prepare: async (task, signal) => {
                await cancelled.refund();
                return prepare(task, signal);
              },
              send,
            })
          ).status,
          "lease-lost",
        );
        const revoked = await makeOrder();
        await revoked.capture();
        assert.equal(
          (
            await processDeliveryJob(pool, {
              testRecipient: email,
              prepare: async (task, signal) => {
                await pool.query(
                  'UPDATE users SET "emailVerified"=false WHERE id=$1',
                  [userId],
                );
                return prepare(task, signal);
              },
              send,
            })
          ).status,
          "lease-lost",
        );
        assert.equal(sends, 2);
        await pool.query('UPDATE users SET "emailVerified"=true WHERE id=$1', [
          userId,
        ]);
        await clearQueue();
        for (const code of [422, 503]) {
          response = code;
          await (await makeOrder()).capture();
          const failed = await run();
          assert.equal(
            (await state(failed.jobId!)).state,
            code === 422 ? "dead" : "uncertain",
          );
          assert.equal((await run()).status, "idle");
        }
        await clearQueue();
        const mixed = await makeOrder(email, userId, true);
        const id = randomUUID();
        const record = {
          ...mixed.record,
          mode: "live",
          orderId: "order_" + id,
          receipt: "receipt_" + id,
        };
        await hooks.onOrder(record);
        await hooks.onReconciled(record, {
          status: "paid",
          payment: { ...mixed.payment, id: "pay_" + id },
        });
        const delivered: string[] = [];
        const cardMessage = randomUUID();
        const processMixed = (testRecipient?: string) =>
          processDeliveryJob(pool, {
            testRecipient,
            prepare: async (task, signal) => {
              if (task.product.format === "video-invitation") {
                assert.equal(task.product.videoId, videoId);
                return prepare(task, signal);
              }
              assert.equal(task.product.format, "digital-e-invitation");
              assert.equal(task.item.origin, "studio");
              return {
                itemId: task.item.id,
                message: {
                  to: email,
                  subject: "Silk & Temple",
                  text: "Card",
                  html: "Card",
                  attachments: cardFiles(),
                },
              };
            },
            send: async (message) => {
              delivered.push(
                message.attachments.map((file) => file.content_type).join(","),
              );
              return {
                id:
                  testRecipient && message.attachments.length > 1
                    ? cardMessage
                    : randomUUID(),
              };
            },
          });
        assert.equal((await processMixed()).status, "accepted");
        assert.equal((await processMixed()).status, "accepted");
        assert.equal((await processMixed()).status, "idle");
        assert.deepEqual(delivered.sort(), [
          "image/jpeg,application/pdf",
          "video/mp4",
        ]);
        delivered.length = 0;
        await Promise.all([mixed.capture(), mixed.capture()]);
        assert.equal((await processMixed()).status, "idle");
        assert.equal((await processMixed("other@example.com")).status, "idle");
        assert.equal((await processMixed(email)).status, "accepted");
        assert.equal((await processMixed(email)).status, "accepted");
        await mixed.capture();
        assert.equal((await processMixed(email)).status, "idle");
        assert.deepEqual(delivered.sort(), [
          "image/jpeg,application/pdf",
          "video/mp4",
        ]);

        const key = process.env.STAGING_RESEND_WEBHOOK_SECRET;
        process.env.STAGING_RESEND_WEBHOOK_SECRET = testSigningSecret;
        try {
          const event = signedOutcome("email.delivered", {
            recipient: email,
            message: cardMessage,
          });
          for (let attempt = 0; attempt < 2; attempt++) {
            const response = await handleDeliveryWebhook(
              new Request(config.origin + "/api/delivery/webhook/", {
                method: "POST",
                ...event,
              }),
            );
            assert.equal(response.status, 200);
          }
        } finally {
          if (key === undefined)
            delete process.env.STAGING_RESEND_WEBHOOK_SECRET;
          else process.env.STAGING_RESEND_WEBHOOK_SECRET = key;
        }
        const q = mixed.record.orderId;
        const admin = await listOrders(pool, {
          q,
          kind: "all",
          status: "all",
          mode: "test",
          days: 0,
          page: 1,
        });
        assert.equal(admin.orders.length, 1);
        assert.equal(
          admin.orders[0].items.find((i) => i.kind === "card")?.delivery,
          "delivered",
        );
        assert.equal(
          admin.orders[0].items.find((i) => i.kind === "video")?.delivery,
          "accepted",
        );
        assert.equal(
          admin.orders[0].items.find((i) => i.kind === "video")?.code,
          videoCode,
        );
        for (const code of [oldCode, videoCode]) {
          const page = await listOrders(pool, {
            q: code.toLowerCase(),
            kind: "video",
            status: "paid",
            mode: "test",
            days: 0,
            page: 1,
          });
          assert.equal(page.orders.filter((o) => o.orderId === q).length, 1);
        }
        const customer = (await purchaseHistory(pool, userId, 1, { q }))
          .orders[0].items;
        assert(
          customer.some(
            (i: { cardDelivery?: string }) => i.cardDelivery === "delivered",
          ),
        );
        assert(
          customer.some(
            (i: { videoDelivery?: string }) => i.videoDelivery === "accepted",
          ),
        );
        assert.equal((await processMixed(email)).status, "idle");
        await pool.query(
          "UPDATE admin_video_publications SET withdrawn_at=now(),withdrawn_by=$2 WHERE id=$1",
          [videoId, userId],
        );
        await pool.query("SELECT sync_video_product($1)", [videoId]);
      },
    );
    await t.test(
      "only live captured purchases enqueue once per item; rollback leaves no intent",
      async () => {
        const testOrder = await order("test");
        await testOrder.capture();
        assert.equal(await claimDeliveryJob(pool), null);
        const live = await order("live", 2);
        assert.equal(await claimDeliveryJob(pool), null);
        await assert.rejects(
          transaction(pool, async (client) => {
            const { rows } = await client.query(
              "UPDATE orders SET status='paid' WHERE provider_order_id=$1 RETURNING id",
              [live.record.orderId],
            );
            await syncDeliveryJobs(client, rows[0].id);
            throw Error("injected rollback");
          }),
          /injected rollback/,
        );
        assert.equal(await claimDeliveryJob(pool), null);
        await Promise.all([live.capture(), live.capture(), live.capture()]);
        const claims = (
          await Promise.all(
            Array.from({ length: 12 }, () => claimDeliveryJob(pool)),
          )
        ).filter((x) => x !== null);
        assert.equal(claims.length, 2);
        assert.equal(new Set(claims.map((x) => x.itemId)).size, 2);
        assert(claims.every((x) => x.attempts === 1));
        await clearQueue();
      },
    );
    await t.test(
      "expired preparation can retry with a new token; stale workers cannot send or acknowledge",
      async () => {
        const live = await order();
        await live.capture();
        const first = (await claimDeliveryJob(pool))!;
        assert(first);
        await pool.query(
          "UPDATE delivery_jobs SET lease_until=now()-interval '1 second' WHERE id=$1",
          [first.id],
        );
        assert.equal(await beginDeliverySend(pool, first, digest), false);
        assert.equal(await recoverExpiredDeliveries(pool), 1);
        assert.equal(
          await claimDeliveryJob(pool),
          null,
          "backoff applies after crashes",
        );
        await pool.query(
          "UPDATE delivery_jobs SET available_at=now() WHERE id=$1",
          [first.id],
        );
        const second = (await claimDeliveryJob(pool))!;
        assert.notEqual(first.token, second.token);
        assert.equal(second.attempts, 2);
        assert.equal(await beginDeliverySend(pool, first, digest), false);
        assert.equal(await beginDeliverySend(pool, second, digest), true);
        assert.equal(
          await acceptDeliverySend(pool, first, "provider-id"),
          false,
        );
        assert.equal(
          await acceptDeliverySend(pool, second, "provider-id"),
          true,
        );
        assert.equal(
          await acceptDeliverySend(pool, second, "duplicate"),
          false,
        );
        assert.equal(
          (await state(second.id)).provider_message_id,
          "provider-id",
        );
      },
    );
    await t.test(
      "lost send outcomes become uncertain and never automatically resend",
      async () => {
        const live = await order();
        await live.capture();
        const lease = (await claimDeliveryJob(pool))!;
        assert.equal(await beginDeliverySend(pool, lease, digest), true);
        assert.equal(await failDeliveryPreparation(pool, lease), false);
        await pool.query(
          "UPDATE delivery_jobs SET lease_until=now()-interval '1 second' WHERE id=$1",
          [lease.id],
        );
        await recoverExpiredDeliveries(pool);
        assert.equal((await state(lease.id)).state, "uncertain");
        assert.equal(await claimDeliveryJob(pool), null);
        assert.equal(
          await acceptDeliverySend(pool, lease, "late-response"),
          false,
        );
        await live.capture();
        assert.equal(await claimDeliveryJob(pool), null);
      },
    );
    await t.test(
      "preparation retries are delayed and bounded; failures store no provider/customer error text",
      async () => {
        const live = await order();
        await live.capture();
        let id = "";
        for (let attempt = 1; attempt <= 5; attempt++) {
          const lease = (await claimDeliveryJob(pool))!;
          assert(lease);
          id = lease.id;
          assert.equal(lease.attempts, attempt);
          assert.equal(await failDeliveryPreparation(pool, lease), true);
          assert.equal(await claimDeliveryJob(pool), null);
          await pool.query(
            "UPDATE delivery_jobs SET available_at=now() WHERE id=$1",
            [id],
          );
        }
        assert.equal((await state(id)).state, "dead");
        assert.equal((await state(id)).failure_code, "PREPARATION_FAILED");
        assert.equal(await claimDeliveryJob(pool), null);
      },
    );
    await t.test(
      "refund fences unsent work and holds in-flight work for reconciliation",
      async () => {
        for (const sending of [false, true]) {
          const live = await order();
          await live.capture();
          const lease = (await claimDeliveryJob(pool))!;
          if (sending)
            assert.equal(await beginDeliverySend(pool, lease, digest), true);
          await live.refund();
          assert.equal(
            (await state(lease.id)).state,
            sending ? "uncertain" : "cancelled",
          );
          assert.equal(await beginDeliverySend(pool, lease, digest), false);
          await live.capture();
          assert.equal(await claimDeliveryJob(pool), null);
        }
      },
    );
    await t.test(
      "worker uses immutable recipient/content and concurrent runs send at most once",
      async () => {
        const live = await order();
        await live.capture();
        let sends = 0;
        const dependencies = {
          prepare: async (
            task: Parameters<
              Parameters<typeof processDeliveryJob>[1]["prepare"]
            >[0],
          ) => {
            const saved = task.item.document as typeof document;
            const contents = (value: typeof document) =>
              [value, ...(value.pages || [])].map((page) => ({
                pageId: page.pageId,
                width: page.width,
                height: page.height,
                layers: page.layers.map(
                  (layer: { id: string; text?: string }) => [
                    layer.id,
                    layer.text ?? "",
                  ],
                ),
              }));
            assert.deepEqual(contents(saved), contents(document));
            assert.equal(task.order.customer.email, `${userId}@example.com`);
            assert.equal(task.product.name, "Delivery fixture");
            return {
              itemId: task.item.id,
              message: {
                to: task.order.customer.email,
                subject: "Invitation",
                html: "<p>Invitation</p>",
                text: "Invitation",
                attachments: cardFiles(),
              },
            };
          },
          send: async (_message: unknown, key: string) => {
            assert.match(key, /^invitation-job\/[0-9a-f-]{36}$/);
            sends++;
            return { id: "captured-provider-id" };
          },
        };
        const results = await Promise.all(
          Array.from({ length: 8 }, () =>
            processDeliveryJob(pool, dependencies),
          ),
        );
        assert.equal(
          results.filter((result) => result.status === "accepted").length,
          1,
        );
        assert.equal(sends, 1);
        assert.equal(
          (await processDeliveryJob(pool, dependencies)).status,
          "idle",
        );
      },
    );
    await t.test(
      "a lost storage acknowledgement retries the exact durable message without rendering again",
      async () => {
        const live = await order();
        await live.capture();
        let preparations = 0,
          sends = 0;
        const dependencies = {
          prepare: async (
            task: Parameters<
              Parameters<typeof processDeliveryJob>[1]["prepare"]
            >[0],
          ) => {
            preparations++;
            return {
              itemId: task.item.id,
              message: {
                to: task.order.customer.email,
                subject: "Invitation",
                html: "<p>Original rendered wording</p>",
                text: "Original rendered wording",
                attachments: cardFiles(),
              },
            };
          },
          send: async (message: { text: string }) => {
            sends++;
            assert.equal(message.text, "Original rendered wording");
            return { id: "accepted-after-storage-recovery" };
          },
        };
        const first = await processDeliveryJob(pool, {
          ...dependencies,
          payloads: {
            get: payloads.get,
            insert: async (id, value) => {
              await payloads.insert(id, value);
              throw Error("Lost storage acknowledgement");
            },
          },
        });
        assert.equal(first.status, "preparation-failed");
        assert.equal(sends, 0);
        assert(await payloads.get(first.jobId!));
        await pool.query(
          "UPDATE delivery_jobs SET available_at=now() WHERE id=$1",
          [first.jobId],
        );
        assert.equal(
          (await processDeliveryJob(pool, dependencies)).status,
          "accepted",
        );
        assert.equal(preparations, 1);
        assert.equal(sends, 1);
      },
    );
    await t.test(
      "unreadable prepared storage cannot cross the provider boundary",
      async () => {
        const live = await order();
        await live.capture();
        let sends = 0;
        const result = await processDeliveryJob(pool, {
          payloads: {
            get: async () => {
              throw Error("Storage unavailable");
            },
            insert: async () => false,
          },
          prepare: async () => {
            throw Error("Must not render without checking the durable payload");
          },
          send: async () => {
            sends++;
            return { id: "unexpected" };
          },
        });
        assert.equal(result.status, "preparation-failed");
        assert.equal(sends, 0);
        assert.equal((await state(result.jobId!)).payload_sha256, null);
        await clearQueue();
      },
    );
    await t.test(
      "worker rejects recipient substitution and never resends an ambiguous provider call",
      async () => {
        const prepare: Parameters<
          typeof processDeliveryJob
        >[1]["prepare"] = async (task) => ({
          itemId: task.item.id,
          message: {
            to: task.order.customer.email,
            subject: "Invitation",
            html: "<p>Invitation</p>",
            text: "Invitation",
            attachments: cardFiles(),
          },
        });
        const wrong = await order();
        await wrong.capture();
        let sends = 0;
        const rejected = await processDeliveryJob(pool, {
          prepare: async (task, signal) => {
            const delivery = await prepare(task, signal);
            delivery.message.to = "wrong@example.com";
            return delivery;
          },
          send: async () => {
            sends++;
            return { id: "unexpected" };
          },
        });
        assert.equal(rejected.status, "preparation-failed");
        assert.equal(sends, 0);
        await clearQueue();
        const live = await order();
        await live.capture();
        const result = await processDeliveryJob(pool, {
          prepare,
          send: async () => {
            sends++;
            throw Error(
              "Ambiguous network failure with private provider details",
            );
          },
        });
        assert.equal(result.status, "needs-reconciliation");
        assert.equal(sends, 1);
        const saved = await state(result.jobId!);
        assert.equal(saved.state, "uncertain");
        assert.equal(saved.failure_code, "SEND_OUTCOME_UNKNOWN");
        assert(!JSON.stringify(saved).includes("private provider"));
        assert.equal(
          (
            await processDeliveryJob(pool, {
              prepare,
              send: async () => {
                sends++;
                return { id: "duplicate" };
              },
            })
          ).status,
          "idle",
        );
        assert.equal(sends, 1);
      },
    );
    await t.test(
      "a refund during rendering prevents the provider call",
      async () => {
        const live = await order();
        await live.capture();
        let sends = 0;
        const result = await processDeliveryJob(pool, {
          prepare: async (task) => {
            await live.refund();
            return {
              itemId: task.item.id,
              message: {
                to: task.order.customer.email,
                subject: "Invitation",
                html: "",
                text: "Invitation",
                attachments: cardFiles(),
              },
            };
          },
          send: async () => {
            sends++;
            return { id: "unexpected" };
          },
        });
        assert.equal(result.status, "lease-lost");
        assert.equal(sends, 0);
      },
    );
    await t.test(
      "worker deadlines abort stuck preparation and hold timed-out sends",
      async (context) => {
        for (const phase of ["prepare", "send"] as const) {
          const live = await order();
          await live.capture();
          let entered!: () => void;
          const started = new Promise<void>((resolve) => {
            entered = resolve;
          });
          let aborted = false;
          let sends = 0;
          context.mock.timers.enable({ apis: ["setTimeout"] });
          try {
            const work = processDeliveryJob(pool, {
              prepare: async (task, signal) => {
                if (phase === "prepare") {
                  signal.addEventListener("abort", () => {
                    aborted = true;
                  });
                  entered();
                  return new Promise(() => {});
                }
                return {
                  itemId: task.item.id,
                  message: {
                    to: task.order.customer.email,
                    subject: "Invitation",
                    html: "",
                    text: "Invitation",
                    attachments: cardFiles(),
                  },
                };
              },
              send: async (_message, _key, signal) => {
                sends++;
                signal.addEventListener("abort", () => {
                  aborted = true;
                });
                entered();
                return new Promise(() => {});
              },
            });
            await started;
            context.mock.timers.tick(phase === "prepare" ? 90001 : 30001);
            const result = await work;
            assert.equal(aborted, true);
            assert.equal(
              result.status,
              phase === "prepare"
                ? "preparation-failed"
                : "needs-reconciliation",
            );
            assert.equal(sends, phase === "prepare" ? 0 : 1);
            assert.equal(
              (await state(result.jobId!)).state,
              phase === "prepare" ? "queued" : "uncertain",
            );
          } finally {
            context.mock.timers.reset();
            await clearQueue();
          }
        }
      },
    );
    await t.test(
      "worker shutdown preserves unsent work and holds an interrupted provider call",
      async () => {
        for (const phase of ["before-claim", "prepare", "send"] as const) {
          await clearQueue();
          const live = await order();
          await live.capture();
          const controller = new AbortController();
          if (phase === "before-claim") controller.abort();
          let entered!: () => void;
          const started = new Promise<void>((resolve) => {
            entered = resolve;
          });
          let sends = 0;
          let receivedSignal: AbortSignal | undefined;
          const work = processDeliveryJob(
            pool,
            {
              prepare: async (task, signal) => {
                receivedSignal = signal;
                if (phase === "prepare") {
                  entered();
                  return new Promise(() => {});
                }
                return {
                  itemId: task.item.id,
                  message: {
                    to: task.order.customer.email,
                    subject: "Invitation",
                    html: "",
                    text: "Invitation",
                    attachments: cardFiles(),
                  },
                };
              },
              send: async (_message, _key, signal) => {
                sends++;
                receivedSignal = signal;
                entered();
                return new Promise(() => {});
              },
            },
            controller.signal,
          );
          if (phase !== "before-claim") {
            await started;
            controller.abort();
          }
          const result = await work;
          assert.equal(
            result.status,
            phase === "before-claim"
              ? "stopped"
              : phase === "prepare"
                ? "preparation-failed"
                : "needs-reconciliation",
          );
          assert.equal(sends, phase === "send" ? 1 : 0);
          if (phase === "before-claim") {
            const queued = await claimDeliveryJob(pool);
            assert.equal(
              queued?.attempts,
              1,
              "stopping must not consume a claim",
            );
          } else {
            assert.equal(receivedSignal?.aborted, true);
            assert.equal(
              (await state(result.jobId!)).state,
              phase === "prepare" ? "queued" : "uncertain",
            );
          }
        }
        await clearQueue();
      },
    );
    await t.test(
      "recovery batches are bounded and queue status excludes customer payloads",
      async () => {
        await assert.rejects(recoverExpiredDeliveries(pool, 0), /batch/);
        await assert.rejects(recoverExpiredDeliveries(pool, 1001), /batch/);
        const live = await order("live", 2);
        await live.capture();
        const leases = await Promise.all([
          claimDeliveryJob(pool),
          claimDeliveryJob(pool),
        ]);
        assert(leases.every(Boolean));
        await pool.query(
          "UPDATE delivery_jobs SET lease_until=now()-interval '1 second' WHERE id=ANY($1::uuid[])",
          [leases.map((lease) => lease!.id)],
        );
        assert.deepEqual(
          await Promise.all([
            recoverExpiredDeliveries(pool, 1),
            recoverExpiredDeliveries(pool, 1),
          ]),
          [1, 1],
        );
        const report = await deliveryQueueStatus(pool);
        assert.equal(report.find((row) => row.state === "queued").count, "2");
        assert.equal(report.find((row) => row.state === "queued").ready, "0");
        for (const row of report)
          assert.deepEqual(Object.keys(row).sort(), [
            "count",
            "expired",
            "oldestAgeSeconds",
            "ready",
            "state",
          ]);
        assert(!JSON.stringify(report).includes(userId));
      },
    );
  } finally {
    await clearQueue();
    await pool.end();
    await rm(payloadDirectory, { recursive: true, force: true });
  }
});
