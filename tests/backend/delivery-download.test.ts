import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { backendConfig, BackendError } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { requirePurchasedInvitation } from "../../src/server/delivery/download";

test("private downloads require the original owner and a currently paid live purchase", async () => {
  const config = backendConfig();
  assert(config.local && process.env.VIZHA_BACKEND_TEST === "true");
  assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
  const pool = createPool(config);
  try {
    await assertDatabaseIdentity(pool, config);
    const owner = randomUUID(),
      stranger = randomUUID();
    for (const id of [owner, stranger])
      await pool.query(
        'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
        [id, "Private download fixture", `${id}@example.com`],
      );
    const unavailable = (error: unknown) =>
      error instanceof BackendError &&
      error.status === 404 &&
      error.code === "NOT_FOUND";
    for (const mode of ["test", "live"]) {
      for (const status of [
        "created",
        "pending",
        "failed",
        "paid",
        "refunded",
      ]) {
        const orderId = randomUUID(),
          itemId = randomUUID();
        await pool.query(
          `INSERT INTO orders(id,user_id,provider_order_id,receipt,mode,currency,subtotal,discount,tax,amount,status,billing_snapshot)
           VALUES($1,$2,$3,$3,$4,'INR',100,0,0,100,$5,'{}')`,
          [orderId, owner, `fixture_${orderId}`, mode, status],
        );
        await pool.query(
          `INSERT INTO order_items(id,order_id,source_item_id,product_id,product_name,snapshot)
           VALUES($1,$2,$3,1,'Private fixture','{}')`,
          [itemId, orderId, itemId],
        );
        if (mode === "live" && status === "paid")
          await requirePurchasedInvitation(pool, owner, itemId);
        else
          await assert.rejects(
            requirePurchasedInvitation(pool, owner, itemId),
            unavailable,
          );
        await assert.rejects(
          requirePurchasedInvitation(pool, stranger, itemId),
          unavailable,
        );
        await assert.rejects(
          requirePurchasedInvitation(pool, "", itemId),
          unavailable,
        );
      }
    }
    for (const invalid of ["../private", "x' OR true --", randomUUID()])
      await assert.rejects(
        requirePurchasedInvitation(pool, owner, invalid),
        unavailable,
      );
  } finally {
    await pool.end();
  }
});
