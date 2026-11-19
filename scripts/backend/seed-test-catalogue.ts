import { readFile } from "node:fs/promises";
import { generatedTestDatabase } from "./isolated-test-database";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
  transaction,
} from "../../src/server/database/pool";
export async function seedTestCatalogue() {
  const config = backendConfig();
  if (
    process.env.VIZHA_BACKEND_TEST !== "true" ||
    [config.databaseURL, config.directURL].some((value) => {
      const url = new URL(value);
      return (
        url.hostname !== "127.0.0.1" ||
        url.port !== "55432" ||
        !generatedTestDatabase(value, config.databaseId) ||
        Boolean(url.search || url.hash)
      );
    })
  )
    throw Error("Isolated local test database only.");
  const pool = createPool(config),
    editor = createPool(config, true);
  try {
    await assertDatabaseIdentity(pool, config);
    const doc = JSON.parse(
      await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
    );
    await transaction(editor, async (client) => {
      const product = await client.query(
        "SELECT id FROM products WHERE legacy_design_id=1 FOR UPDATE",
      );
      if (product.rowCount !== 1)
        throw Error("Required test catalogue product is missing.");
      const id = product.rows[0].id;
      for (const revision of ["test-fixture", "legacy-v1"]) {
        await client.query(
          "INSERT INTO product_template_revisions(product_id,revision,document,assets) VALUES($1,$2,$3,'{}'::jsonb) ON CONFLICT DO NOTHING",
          [id, revision, doc],
        );
        const stored = await client.query(
          "SELECT document=$3::jsonb AS matches FROM product_template_revisions WHERE product_id=$1 AND revision=$2",
          [id, revision, doc],
        );
        if (stored.rows[0]?.matches !== true)
          throw Error(
            `Stale test catalogue revision: ${revision}. Recreate the isolated test database.`,
          );
      }
      await client.query(
        `UPDATE products SET metadata=metadata||'{"templateRevision":"test-fixture"}'::jsonb WHERE id=$1`,
        [id],
      );
    });
  } finally {
    await pool.end();
    await editor.end();
  }
}
