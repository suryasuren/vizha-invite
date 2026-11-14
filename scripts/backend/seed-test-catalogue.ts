import { readFile } from "node:fs/promises";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
export async function seedTestCatalogue() {
  const config = backendConfig(),
    url = new URL(config.databaseURL);
  if (
    process.env.VIZHA_BACKEND_TEST !== "true" ||
    url.hostname !== "127.0.0.1" ||
    url.pathname !== "/vizha_staging_test"
  )
    throw Error("Isolated local test database only.");
  const pool = createPool(config),
    editor = createPool(config, true);
  try {
    await assertDatabaseIdentity(pool, config);
    const doc = JSON.parse(
      await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
    );
    for (const revision of ["test-fixture", "legacy-v1"])
      await editor.query(
        "INSERT INTO product_template_revisions(product_id,revision,document,assets) SELECT id,$1,$2,'{}'::jsonb FROM products WHERE legacy_design_id=1 ON CONFLICT DO NOTHING",
        [revision, doc],
      );
    await editor.query(
      `UPDATE products SET metadata=metadata||'{"templateRevision":"test-fixture"}'::jsonb WHERE legacy_design_id=1`,
    );
  } finally {
    await pool.end();
    await editor.end();
  }
}
