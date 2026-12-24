import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { publicCatalogue } from "../../src/server/commerce/catalogue";
import { purchaseHistory } from "../../src/server/commerce/orders";
import { contractJSON } from "../../src/server/api/contracts.js";

if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  new URL(process.env.STAGING_DATABASE_URL!).pathname !==
    "/" + testDatabaseName()
)
  throw Error("Isolated local test database required.");

test("offset pagination has bounded pages, deterministic ties, correct lookahead and isolated owners/filters", async () => {
  const pool = createPool(backendConfig(), true);
  const client = await pool.connect();
  const suffix = randomUUID();
  try {
    await client.query("BEGIN");
    const db = client as unknown as Pool;
    const slug = `page-${suffix}`;
    const category = (
      await client.query(
        "INSERT INTO product_categories(slug,name) VALUES($1,'Page fixture') RETURNING id",
        [slug],
      )
    ).rows[0].id;
    const products = (
      await client.query(
        `INSERT INTO products(type_id,code,slug,name,status)
      SELECT t.id,$1 || '-' || lpad(n::text,3,'0'),$2 || '-' || n,'Page fixture','active'
      FROM product_types t CROSS JOIN generate_series(1,52) n WHERE t.code='digital-e-invitation' RETURNING id`,
        [`PAGE-${suffix.toUpperCase()}`, slug],
      )
    ).rows;
    for (const product of products) {
      await client.query(
        "INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount) VALUES($1,$2,'Default',true,100)",
        [product.id, `PAGE-${product.id.toUpperCase()}`],
      );
      await client.query(
        "INSERT INTO product_category_links(product_id,category_id) VALUES($1,$2)",
        [product.id, category],
      );
    }
    const first = await publicCatalogue(db, 1, slug);
    const second = await publicCatalogue(db, 2, slug);
    assert.equal(first.products.length, 50);
    assert.equal(first.hasMore, true);
    assert.equal(second.products.length, 2);
    assert.equal(second.hasMore, false);
    const ids = [...first.products, ...second.products].map((row) => row.id);
    assert.equal(new Set(ids).size, 52);
    assert.deepEqual(
      (await publicCatalogue(db, 1, slug)).products,
      first.products,
    );
    assert.deepEqual(await publicCatalogue(db, 10000, slug), {
      products: [],
      page: 10000,
      hasMore: false,
    });
    assert.deepEqual(
      (await publicCatalogue(db, 1, `unknown-${suffix}`)).products,
      [],
    );
    await client.query(
      "UPDATE product_categories SET status='archived' WHERE id=$1",
      [category],
    );
    assert.deepEqual((await publicCatalogue(db, 1, slug)).products, []);

    const owner = randomUUID(),
      other = randomUUID();
    for (const user of [owner, other])
      await client.query(
        "INSERT INTO users(id,name,email,\"emailVerified\") VALUES($1,'Page fixture',$2,true)",
        [user, `${user}@example.com`],
      );
    await client.query(
      `INSERT INTO orders(user_id,provider_order_id,receipt,mode,currency,subtotal,discount,tax,amount,billing_snapshot,created_at)
      SELECT $1,'order_' || $2 || n,'receipt_' || $2 || n,'test','INR',100,0,18,118,'{}','2026-01-01' FROM generate_series(1,21) n`,
      [owner, suffix.replaceAll("-", "")],
    );
    const history = await purchaseHistory(db, owner);
    const next = await purchaseHistory(db, owner, 2);
    assert.equal(history.orders.length, 20);
    assert.equal(history.hasMore, true);
    assert.equal(next.orders.length, 1);
    assert.equal(next.hasMore, false);
    assert.deepEqual(next.counts, {
      all: 21,
      paid: 0,
      failed: 0,
      cancelled: 0,
    });
    assert.equal(
      new Set([...history.orders, ...next.orders].map((row) => row.id)).size,
      21,
    );
    assert.deepEqual(await purchaseHistory(db, owner), history);
    assert.deepEqual((await purchaseHistory(db, other)).orders, []);
    assert.deepEqual((await purchaseHistory(db, owner, 10000)).orders, []);
    assert.equal(
      (await contractJSON("orders", history).json()).orders.length,
      20,
    );
    const last = next.orders[0];
    await client.query("UPDATE orders SET status='failed' WHERE id=$1", [
      last.id,
    ]);
    await client.query(
      `INSERT INTO order_items(order_id,source_item_id,product_id,product_name,snapshot)
       VALUES ($1,'first',1,'Silk & Gold','{}'), ($1,'second',1,'Wedding 100%','{}')`,
      [last.id],
    );
    for (const q of ["WEDDING", "%", last.orderId.toUpperCase()]) {
      const result = await purchaseHistory(db, owner, 1, {
        q,
        status: "failed",
      });
      assert.deepEqual(
        result.orders.map((row) => row.id),
        [last.id],
      );
      assert.deepEqual(result.counts, {
        all: 1,
        failed: 1,
        paid: 0,
        cancelled: 0,
      });
      assert.equal((await purchaseHistory(db, other, 1, { q })).counts.all, 0);
      const empty = await purchaseHistory(db, owner, 1, { q, status: "paid" });
      assert.deepEqual(empty.orders, []);
      assert.deepEqual(empty.counts, result.counts);
    }
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});
