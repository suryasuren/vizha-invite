import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { publicCatalogue } from "../../src/server/commerce/catalogue";

/** Synthetic rows stay uncommitted and are always rolled back. */
export async function rehearsePagination(
  pool: Pool,
  expectedDatabaseId: string,
) {
  assert.match(expectedDatabaseId, /^[a-f0-9-]{36}$/i);
  const client = await pool.connect();
  const slug = `acceptance-${randomUUID()}`;
  const measurements: { page: number; rows: number; durationMs: number }[] = [];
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
      plans.push({ page, plan: plan.rows[0]["QUERY PLAN"] });
    }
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
  return {
    status: "PASS",
    fixtureProducts: 1000,
    measurements,
    plans,
    cleanupVerified: true,
    scope:
      "Real application pagination query over 1,000 uncommitted synthetic products with staging identity and role checks. All writes rolled back. This is a scoped query rehearsal, not an API load or soak certification.",
  };
}
