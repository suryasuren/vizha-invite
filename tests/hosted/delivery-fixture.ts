import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import sharp from "sharp";
import type { Readable } from "node:stream";
import {
  S3Client,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
  transaction,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { createAuthentication } from "../../src/server/auth/factory";
import { handleAuth } from "../../src/server/auth/handler";
import { rateKey } from "../../src/server/auth/rate-limit";
import { deliveryArchiveConfig } from "../../src/server/delivery/archive-config.js";
import { privateDeliveryStore } from "../../src/server/delivery/archive-store.js";
import { withDeliveryArchive } from "../../scripts/lib/delivery-archive.mjs";
const origin = "https://six-batches--vizha-readiness-1a7b6313.netlify.app";
assert.equal(process.env.VIZHA_HOSTED_DELIVERY_ACCEPTANCE, "true");
const journal = ".local/hosted-delivery/fixture.json";
const config = backendConfig();
assert.equal(config.environment, "staging");
assert.equal(config.origin, origin);
assert.equal(config.databaseId, "8f087c34-8382-4ac7-8dee-3f37e6c2c191");
assert.equal(config.databaseRole, "vizha_staging_app");
const db = new URL(config.databaseURL);
assert.equal(db.hostname, "aws-1-ap-south-1.pooler.supabase.com");
assert.equal(db.port, "6543");
assert.equal(
  decodeURIComponent(db.username),
  "vizha_staging_app.iazmkcioiqbksdnuwukq",
);
const pool = createPool(config),
  action = process.argv[2];
let phase = "identity";
const save = async (f: any) =>
  writeFile(journal, JSON.stringify(f), { mode: 0o600 });
async function otp(account: any) {
  const isolated = {
    ...config,
    emailAllowlist: [account.email],
    emailKey: "captured",
    emailFrom: "Fixture <fixture@example.invalid>",
  };
  const auth = createAuthentication(isolated, pool, async (data) => {
    assert.equal(data.email, account.email);
    account.otp = data.otp;
  });
  const response = await handleAuth(
    new Request(`${origin}/api/auth/email-otp/send-verification-otp/`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ email: account.email }),
    }),
    async () => ({ config: isolated, pool, auth }),
  );
  assert.equal(response.status, 200);
  assert.match(account.otp, /^\d{6}$/);
}
try {
  await assertDatabaseIdentity(pool, config);
  await assertDatabaseSchema(pool);
  phase = action;
  if (action === "prepare") {
    await mkdir(".local/hosted-delivery", { recursive: true, mode: 0o700 });
    const runId = randomUUID(),
      f = {
        runId,
        origin,
        itemId: randomUUID(),
        orderId: randomUUID(),
        accounts: ["owner", "other"].map((role) => ({
          role,
          email: `delivery-${runId}-${role}@example.invalid`,
          otp: "",
        })),
        archive: null,
      };
    await writeFile(journal, JSON.stringify(f), { flag: "wx", mode: 0o600 });
    for (const a of f.accounts) {
      await otp(a);
      await save(f);
    }
    console.log(
      JSON.stringify({
        status: "READY",
        fixtureAccounts: 2,
        providerDelivery: false,
      }),
    );
  } else {
    const f = JSON.parse(await readFile(journal, "utf8"));
    assert.equal(f.origin, origin);
    assert.match(f.runId, /^[a-f0-9-]{36}$/);
    assert.deepEqual(
      f.accounts.map((a: any) => a.email),
      ["owner", "other"].map(
        (role) => `delivery-${f.runId}-${role}@example.invalid`,
      ),
    );
    if (action === "owner-otp" || action === "other-otp") {
      await otp(f.accounts[action === "owner-otp" ? 0 : 1]);
      await save(f);
      console.log(JSON.stringify({ status: "READY", providerDelivery: false }));
    } else if (action === "seed-order") {
      const users = await pool.query("SELECT id FROM users WHERE email=$1", [
        f.accounts[0].email,
      ]);
      assert.equal(users.rowCount, 1);
      f.ownerId = users.rows[0].id;
      await save(f);
      await transaction(pool, async (c) => {
        await c.query(
          `INSERT INTO orders(id,user_id,provider_order_id,receipt,mode,currency,subtotal,discount,tax,amount,status,billing_snapshot) VALUES($1,$2,$3,$3,'live','INR',100,0,0,100,'paid',$4)`,
          [
            f.orderId,
            f.ownerId,
            `fixture_delivery_${f.runId}`,
            JSON.stringify({
              acceptanceFixture: true,
              runId: f.runId,
              noProviderPayment: true,
            }),
          ],
        );
        await c.query(
          `INSERT INTO order_items(id,order_id,source_item_id,product_id,product_name,snapshot) VALUES($1,$2,$3,1,'Generated download acceptance fixture',$4)`,
          [
            f.itemId,
            f.orderId,
            f.itemId,
            JSON.stringify({ acceptanceFixture: true, runId: f.runId }),
          ],
        );
      });
      const bytes = await sharp(randomBytes(1440 * 1920 * 3), {
        raw: { width: 1440, height: 1920, channels: 3 },
      })
        .png()
        .toBuffer();
      const pages = [1, 2].map((n) => ({
        filename: `invitation-page-0${n}.png`,
        width: 1440,
        height: 1920,
        content: bytes.toString("base64"),
      }));
      assert(
        pages.reduce((n, p) => n + p.content.length, 0) > 18 * 1024 * 1024,
      );
      const source = createHash("sha256")
        .update(JSON.stringify(pages))
        .digest("hex");
      const store = privateDeliveryStore(
        deliveryArchiveConfig("staging", "writer"),
      );
      try {
        await withDeliveryArchive(
          pages,
          async (archive: {
            bytes: number;
            sha256: string;
            contentMD5: string;
            pages: number;
            open(): Readable;
          }) => {
            await store.publish(f.itemId, archive, source);
            f.archive = {
              bytes: archive.bytes,
              sha256: archive.sha256,
              pageSHA256: createHash("sha256").update(bytes).digest("hex"),
              pageBytes: bytes.length,
              pages: 2,
              width: 1440,
              height: 1920,
            };
            await save(f);
          },
        );
      } finally {
        store.close();
      }
      console.log(
        JSON.stringify({
          status: "READY",
          generatedPurchase: true,
          noProviderPayment: true,
          immutableAuditRetained: true,
          archive: f.archive,
        }),
      );
    } else if (
      action === "refund" ||
      action === "unpaid" ||
      action === "paid"
    ) {
      const result = await pool.query(
        "UPDATE orders SET status=$1 WHERE id=$2 AND user_id=$3 AND provider_order_id=$4 RETURNING id",
        [
          action === "refund"
            ? "refunded"
            : action === "unpaid"
              ? "pending"
              : "paid",
          f.orderId,
          f.ownerId,
          `fixture_delivery_${f.runId}`,
        ],
      );
      assert.equal(result.rowCount, 1);
      console.log(
        JSON.stringify({
          status: "READY",
          generatedOrderStatus: action,
          noProviderCalls: true,
        }),
      );
    } else if (action === "cleanup") {
      const writerConfig = deliveryArchiveConfig("staging", "writer"),
        client = new S3Client({
          region: "auto",
          endpoint: writerConfig.endpoint,
          credentials: writerConfig.credentials,
          forcePathStyle: true,
          maxAttempts: 1,
        });
      try {
        await client.send(
          new DeleteObjectCommand({
            Bucket: writerConfig.bucket,
            Key: `invitations/${f.itemId}.zip`,
          }),
          { abortSignal: AbortSignal.timeout(30000) },
        );
        await assert.rejects(
          () =>
            client.send(
              new HeadObjectCommand({
                Bucket: writerConfig.bucket,
                Key: `invitations/${f.itemId}.zip`,
              }),
              { abortSignal: AbortSignal.timeout(15000) },
            ),
          (e: any) => e?.$metadata?.httpStatusCode === 404,
        );
      } finally {
        client.destroy();
      }
      await transaction(pool, async (c) => {
        const users = await c.query(
          "SELECT id,email FROM users WHERE email=ANY($1::text[]) FOR UPDATE",
          [f.accounts.map((a: any) => a.email)],
        );
        const ids = users.rows.map((x) => x.id);
        assert.equal(
          (
            await c.query(
              "SELECT count(*)::int AS n FROM payments WHERE order_id=$1",
              [f.orderId],
            )
          ).rows[0].n,
          0,
        );
        assert.equal(
          (
            await c.query(
              "SELECT count(*)::int AS n FROM delivery_jobs WHERE order_item_id=$1",
              [f.itemId],
            )
          ).rows[0].n,
          0,
        );
        await c.query(
          `UPDATE orders SET status='refunded' WHERE id=$1 AND provider_order_id=$2`,
          [f.orderId, `fixture_delivery_${f.runId}`],
        );
        await c.query(
          'DELETE FROM auth_sessions WHERE "userId"=ANY($1::text[])',
          [ids],
        );
        for (const a of f.accounts) {
          for (const prefix of [
            "sign-in-otp-",
            "email-verification-otp-",
            "forget-password-otp-",
          ])
            await c.query(
              "DELETE FROM auth_verifications WHERE identifier=$1",
              [prefix + a.email],
            );
        }
        const keys = users.rows.flatMap(({ id, email }) => [
          ...["cooldown", "hour", "attempt"].map((label) =>
            rateKey(config.secret, `${label}:${email}`),
          ),
          ...["profile:write", "orders:read", "delivery:read"].map((op) =>
            rateKey(config.secret, `staging:${op}:${id}`),
          ),
        ]);
        await c.query("DELETE FROM request_limits WHERE key=ANY($1::text[])", [
          keys,
        ]);
        assert.equal(
          (
            await c.query(
              'SELECT count(*)::int AS n FROM auth_sessions WHERE "userId"=ANY($1::text[])',
              [ids],
            )
          ).rows[0].n,
          0,
        );
      });
      for (const a of f.accounts) a.otp = "";
      f.cleanup = {
        status: "PASS",
        archiveRemoved: true,
        sessionsRemoved: true,
        verificationCodesRemoved: true,
        immutableGeneratedPurchaseRetained: true,
        noProviderCalls: true,
        checkedAt: new Date().toISOString(),
      };
      await save(f);
      console.log(JSON.stringify(f.cleanup));
    } else throw Error("Unknown fixture operation");
  }
} catch (error) {
  console.error(
    JSON.stringify({
      status: "FAIL",
      phase,
      kind: error instanceof Error ? error.name : "Unknown",
      code: (error as any)?.code || null,
      message:
        "Generated fixture operation failed; private recovery journal retained.",
    }),
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
