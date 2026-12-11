import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
  transaction,
} from "../../src/server/database/pool";
import { generatedTestDatabase } from "./isolated-test-database";
export async function readPublishedTestCatalogue() {
  const config = backendConfig();
  if (config.environment !== "staging")
    throw Error("Read Staging public catalogue only");
  const pool = createPool(config);
  try {
    await assertDatabaseIdentity(pool, config);
    return (
      await pool.query(`SELECT p.legacy_design_id,p.code,p.slug,p.name,p.description,p.preview_image,p.template_key,p.metadata,r.document,r.assets,r.revision,v.unit_amount,
 ARRAY(SELECT c.slug FROM product_category_links l JOIN product_categories c ON c.id=l.category_id WHERE l.product_id=p.id) AS categories
 FROM products p JOIN product_template_revisions r ON r.product_id=p.id AND r.revision=p.metadata->>'templateRevision' JOIN product_variants v ON v.product_id=p.id AND v.is_default WHERE p.status='active' ORDER BY p.code`)
    ).rows;
  } finally {
    await pool.end();
  }
}
export async function seedPublishedTestCatalogue(
  rows: Awaited<ReturnType<typeof readPublishedTestCatalogue>>,
) {
  const config = backendConfig();
  if (!generatedTestDatabase(config.databaseURL, config.databaseId))
    throw Error("Generated test database only");
  const identity = createPool(config);
  try {
    await assertDatabaseIdentity(identity, config);
  } finally {
    await identity.end();
  }
  const pool = createPool(config, true);
  try {
    await transaction(pool, async (db) => {
      for (const row of rows) {
        const result = await db.query(
          `INSERT INTO products(legacy_design_id,type_id,code,slug,name,description,preview_image,template_key,metadata,status,published_at) SELECT $1,id,$2,$3,$4,$5,$6,$7,$8,'active',now() FROM product_types WHERE code='digital-e-invitation' ON CONFLICT(legacy_design_id) DO UPDATE SET code=excluded.code,name=excluded.name,description=excluded.description,preview_image=excluded.preview_image,template_key=excluded.template_key,metadata=excluded.metadata RETURNING id`,
          [
            row.legacy_design_id,
            row.code,
            row.slug,
            row.name,
            row.description,
            row.preview_image,
            row.template_key,
            row.metadata,
          ],
        );
        const id = result.rows[0].id;
        await db.query(
          `INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount) SELECT $1,$2,'Digital invitation',true,$3 WHERE NOT EXISTS(SELECT 1 FROM product_variants WHERE product_id=$1 AND is_default)`,
          [id, row.code + "-AUDIT", row.unit_amount],
        );
        await db.query(
          `INSERT INTO product_template_revisions(product_id,revision,document,assets) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
          [id, row.revision, row.document, row.assets],
        );
        for (const category of row.categories)
          await db.query(
            `INSERT INTO product_category_links(product_id,category_id) SELECT $1,id FROM product_categories WHERE slug=$2 ON CONFLICT DO NOTHING`,
            [id, category],
          );
      }
    });
  } finally {
    await pool.end();
  }
}
