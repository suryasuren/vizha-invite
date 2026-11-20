import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import {
  publicCatalogue,
  storefrontCatalogue,
} from "../../src/server/commerce/catalogue";
import { purchaseHistory } from "../../src/server/commerce/orders";

/** Synthetic rows stay uncommitted and are always rolled back. */
export async function rehearsePagination(
  pool: Pool,
  expectedDatabaseId: string,
) {
  assert.match(expectedDatabaseId, /^[a-f0-9-]{36}$/i);
  const client = await pool.connect();
  const slug = `acceptance-${randomUUID()}`;
  const owners = [randomUUID(), randomUUID()];
  const measurements: {
    query: string;
    page: number;
    rows: number;
    durationMs: number;
  }[] = [];
  const plans: unknown[] = [];
  let discard = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout='15s'");
    await client.query("SET LOCAL lock_timeout='3s'");
    const identity = await client.query(
      "SELECT environment,instance_id FROM deployment_identity WHERE singleton=true FOR SHARE",
    );
    assert.equal(identity.rows[0]?.environment, "staging");
    assert.equal(identity.rows[0]?.instance_id, expectedDatabaseId);
    const role = (
      await client.query(
        "SELECT current_user AS name,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user",
      )
    ).rows[0];
    assert.equal(role.name, "vizha_staging_migrations");
    assert(
      !role.rolsuper &&
        !role.rolbypassrls &&
        !role.rolcreatedb &&
        !role.rolcreaterole,
    );
    const category = (
      await client.query(
        "INSERT INTO product_categories(slug,name) VALUES($1,'Pagination acceptance fixture') RETURNING id",
        [slug],
      )
    ).rows[0].id;
    const products = await client.query(
      `INSERT INTO products(type_id,code,slug,name,status)
       SELECT t.id,upper($1)||'-'||lpad(n::text,4,'0'),$1||'-'||n,'Pagination acceptance fixture','active'
       FROM product_types t CROSS JOIN generate_series(1,1000) n
       WHERE t.code='digital-e-invitation' AND t.status='available' RETURNING id`,
      [slug],
    );
    assert.equal(products.rowCount, 1000);
    const ids = products.rows.map((row) => row.id);
    const legacyBase = (
      await client.query(
        "SELECT coalesce(max(legacy_design_id),0)::int AS n FROM products",
      )
    ).rows[0].n;
    await client.query(
      "UPDATE products p SET legacy_design_id=$2+fixture.n::int FROM unnest($1::uuid[]) WITH ORDINALITY AS fixture(id,n) WHERE p.id=fixture.id",
      [ids, legacyBase],
    );
    const designIds = ids.map((_, index) => legacyBase + index + 1);
    await client.query(
      "INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount) SELECT id,upper('PAG-'||id::text),'Fixture',true,24900 FROM unnest($1::uuid[]) AS id",
      [ids],
    );
    await client.query(
      "INSERT INTO product_category_links(product_id,category_id) SELECT id,$2 FROM unnest($1::uuid[]) AS id",
      [ids, category],
    );
    // Capture the actual application's SQL rather than maintain a second query.
    let sql = "";
    const traced = {
      query: (text: string, values: unknown[]) => {
        sql = text;
        return client.query(text, values);
      },
    } as unknown as Pool;
    const pages = [];
    for (const page of [1, 2, 20, 21, 10000, 1]) {
      const started = performance.now();
      const result = await publicCatalogue(traced, page, slug);
      measurements.push({
        query: "publicCatalogue",
        page,
        rows: result.products.length,
        durationMs: performance.now() - started,
      });
      assert.equal(result.page, page);
      assert.equal(result.products.length, page <= 20 ? 50 : 0);
      assert.equal(result.hasMore, page < 20);
      assert(
        result.products.every((product) =>
          product.categories.some((c: { slug: string }) => c.slug === slug),
        ),
      );
      pages.push(result.products.map((product) => product.id));
    }
    assert.deepEqual(pages[0], pages[5]);
    assert.equal(new Set([...pages[0], ...pages[1], ...pages[2]]).size, 150);
    for (const page of [1, 20, 10000]) {
      const plan = await client.query(
        `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
        [(page - 1) * 50, slug],
      );
      plans.push({
        query: "publicCatalogue",
        page,
        plan: plan.rows[0]["QUERY PLAN"],
      });
    }
    const storefrontPages = [];
    for (const page of [1, 2, 20, 21, 10000, 1]) {
      const started = performance.now();
      const result = await storefrontCatalogue(traced, page, designIds);
      measurements.push({
        query: "storefrontCatalogue",
        page,
        rows: result.products.length,
        durationMs: performance.now() - started,
      });
      assert.equal(result.page, page);
      assert.equal(result.products.length, page <= 20 ? 50 : 0);
      assert.equal(result.hasMore, page < 20);
      assert(
        result.products.every((product) => designIds.includes(product.id)),
      );
      storefrontPages.push(result.products.map((product) => product.id));
    }
    assert.deepEqual(storefrontPages[0], storefrontPages[5]);
    assert.equal(
      new Set([
        ...storefrontPages[0],
        ...storefrontPages[1],
        ...storefrontPages[2],
      ]).size,
      150,
    );
    for (const includeDocuments of [true, false])
      for (const page of [1, 20, 10000]) {
        const plan = await client.query(
          `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
          [(page - 1) * 50, designIds, includeDocuments],
        );
        plans.push({
          query: "storefrontCatalogue",
          page,
          includeDocuments,
          plan: plan.rows[0]["QUERY PLAN"],
        });
      }

    for (const owner of owners) {
      await client.query(
        "INSERT INTO users(id,name,email,\"emailVerified\") VALUES($1,'Pagination acceptance fixture',$2,true)",
        [owner, `${owner}@example.invalid`],
      );
      await client.query(
        `INSERT INTO orders(user_id,provider_order_id,receipt,mode,currency,subtotal,discount,tax,amount,billing_snapshot,created_at)
         SELECT $1,'order_acceptance_'||$1||'_'||n,'receipt_acceptance_'||$1||'_'||n,'test','INR',100,0,18,118,'{}','2026-01-01'
         FROM generate_series(1,500) n`,
        [owner],
      );
    }
    await client.query(
      `INSERT INTO order_items(order_id,source_item_id,product_id,product_name,snapshot)
       SELECT id,'fixture', $2,'Pagination acceptance fixture','{}' FROM orders WHERE user_id=ANY($1::text[])`,
      [owners, designIds[0]],
    );
    await client.query(
      `INSERT INTO payments(order_id,provider_payment_id,amount,currency,method,status)
       SELECT id,'pay_acceptance_'||id,118,'INR','test','authorized' FROM orders WHERE user_id=ANY($1::text[])`,
      [owners],
    );
    const historyPages: string[][] = [];
    for (const page of [1, 2, 25, 26, 10000, 1]) {
      const started = performance.now();
      const result = await purchaseHistory(traced, owners[0], page);
      measurements.push({
        query: "purchaseHistory",
        page,
        rows: result.orders.length,
        durationMs: performance.now() - started,
      });
      assert.equal(result.page, page);
      assert.equal(result.orders.length, page <= 25 ? 20 : 0);
      assert.equal(result.hasMore, page < 25);
      assert(
        result.orders.every(
          (order) =>
            order.orderId.startsWith(`order_acceptance_${owners[0]}_`) &&
            order.items.length === 1 &&
            order.payments.length === 1,
        ),
      );
      historyPages.push(result.orders.map((order) => order.id));
    }
    assert.deepEqual(historyPages[0], historyPages[5]);
    assert.equal(
      new Set([...historyPages[0], ...historyPages[1], ...historyPages[2]])
        .size,
      60,
    );
    for (const page of [1, 25, 10000]) {
      const plan = await client.query(
        `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
        [owners[0], (page - 1) * 20],
      );
      plans.push({
        query: "purchaseHistory",
        page,
        plan: plan.rows[0]["QUERY PLAN"],
      });
    }
    const other = await purchaseHistory(traced, owners[1]);
    assert.equal(other.orders.length, 20);
    assert(
      other.orders.every(
        (order) =>
          order.orderId.startsWith(`order_acceptance_${owners[1]}_`) &&
          !historyPages.flat().includes(order.id),
      ),
    );
  } finally {
    try {
      await client.query("ROLLBACK");
    } catch {
      discard = true;
      throw Error(
        "Pagination rehearsal rollback failed; connection discarded.",
      );
    } finally {
      client.release(discard);
    }
  }
  const remaining = await pool.query(
    "SELECT count(*)::int AS n FROM product_categories WHERE slug=$1",
    [slug],
  );
  assert.equal(remaining.rows[0].n, 0, "Synthetic category must not persist");
  const residual = await pool.query(
    "SELECT count(*)::int AS n FROM products WHERE slug LIKE $1",
    [`${slug}-%`],
  );
  assert.equal(residual.rows[0].n, 0, "Synthetic products must not persist");
  for (const table of ["users", "orders"]) {
    const remaining = await pool.query(
      `SELECT count(*)::int AS n FROM ${table} WHERE ${table === "users" ? "id" : "user_id"}=ANY($1::text[])`,
      [owners],
    );
    assert.equal(
      remaining.rows[0].n,
      0,
      "Synthetic accounts and orders must not persist",
    );
  }
  return {
    status: "PASS",
    fixtureProducts: 1000,
    fixtureOrders: 1000,
    measurements,
    plans,
    cleanupVerified: true,
    scope:
      "Real public/storefront catalogue and owner-scoped order-history queries over 1,000 uncommitted synthetic products and 1,000 orders with items and payment rows. Staging identity and role checked; all writes rolled back. No provider calls. This verifies bounded pagination and query plans, not payload realism, API load, soak or cross-request snapshot consistency.",
  };
}
