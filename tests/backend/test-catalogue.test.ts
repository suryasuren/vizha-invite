import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import test from "node:test";
import assert from "node:assert/strict";
import { seedTestCatalogue } from "../../scripts/backend/seed-test-catalogue";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";

const config = backendConfig();
if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  [config.databaseURL, config.directURL].some((value) => {
    const url = new URL(value);
    return (
      url.hostname !== "127.0.0.1" ||
      url.port !== "55432" ||
      url.pathname !== "/" + testDatabaseName() ||
      Boolean(url.search || url.hash)
    );
  })
)
  throw Error("Isolated local test database required.");

test("catalogue seeding is repeatable and rejects stale fixtures atomically", async () => {
  const editor = createPool(config, true);
  let original:
    | { id: string; metadata: unknown; revisions: Record<string, unknown>[] }
    | undefined;
  try {
    await seedTestCatalogue();
    const product = (
      await editor.query(
        "SELECT id,metadata FROM products WHERE legacy_design_id=1",
      )
    ).rows[0];
    const readRevisions = async () =>
      (
        await editor.query(
          "SELECT revision,document,assets,source_archive FROM product_template_revisions WHERE product_id=$1 AND revision IN ('test-fixture','legacy-v1') ORDER BY revision",
          [product.id],
        )
      ).rows;
    original = {
      id: product.id,
      metadata: product.metadata,
      revisions: await readRevisions(),
    };
    assert.equal(original.revisions.length, 2);
    await seedTestCatalogue();
    assert.deepEqual(await readRevisions(), original.revisions);

    await editor.query(
      "DELETE FROM product_template_revisions WHERE product_id=$1 AND revision='test-fixture'",
      [product.id],
    );
    await editor.query(
      `UPDATE product_template_revisions SET document=document||'{"staleFixtureProbe":true}'::jsonb WHERE product_id=$1 AND revision='legacy-v1'`,
      [product.id],
    );
    const beforeFailure = await readRevisions();
    await assert.rejects(seedTestCatalogue(), /Stale test catalogue revision/);
    assert.deepEqual(await readRevisions(), beforeFailure);
    assert.deepEqual(
      (
        await editor.query("SELECT metadata FROM products WHERE id=$1", [
          product.id,
        ])
      ).rows[0].metadata,
      product.metadata,
    );
  } finally {
    try {
      if (original)
        for (const row of original.revisions)
          await editor.query(
            "INSERT INTO product_template_revisions(product_id,revision,document,assets,source_archive) VALUES($1,$2,$3,$4,$5) ON CONFLICT(product_id,revision) DO UPDATE SET document=excluded.document,assets=excluded.assets,source_archive=excluded.source_archive",
            [
              original.id,
              row.revision,
              row.document,
              row.assets,
              row.source_archive,
            ],
          );
    } finally {
      await editor.end();
    }
  }
});

test("fixture seeding rejects either connection leaving the isolated target", async () => {
  for (const key of [
    "STAGING_DATABASE_URL",
    "STAGING_DATABASE_DIRECT_URL",
  ] as const) {
    const original = process.env[key];
    try {
      for (const field of [
        "hostname",
        "port",
        "pathname",
        "search",
        "hash",
      ] as const) {
        const url = new URL(original!);
        url[field] = {
          hostname: "database.example.invalid",
          port: "5432",
          pathname: "/vizha_staging",
          search: "?host=database.example.invalid",
          hash: "#unexpected",
        }[field];
        process.env[key] = url.toString();
        await assert.rejects(
          seedTestCatalogue(),
          /Isolated local test database only/,
        );
      }
    } finally {
      process.env[key] = original;
    }
  }
});
