import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import {
  prepareTemplate,
  publishTemplate,
  templatePreview,
} from "../../src/server/admin/publication";
import {
  startTemplate,
  putTemplatePart,
  completeTemplate,
  listTemplates,
} from "../../src/server/admin/templates";
import { digest, templateStorage } from "../../src/server/admin/storage";
import {
  storefrontCatalogue,
  publicCatalogue,
  checkoutProducts,
} from "../../src/server/commerce/catalogue";
import { derivedAssetBytes } from "../../src/server/admin/derived-assets";
import { backend } from "../../src/server/runtime";
const config = backendConfig();
assert.equal(new URL(config.databaseURL).pathname, `/${testDatabaseName()}`);
const pool = createPool(config),
  editor = createPool(config, true),
  storage = templateStorage(config);
const ids: string[] = [];
after(async () => {
  for (const id of ids) await storage.remove(id);
  storage.close();
  await pool.end();
  await editor.end();
  await backend().pool.end();
});
const doc = {
  version: 1,
  design: 1,
  language: "en",
  width: 600,
  height: 900,
  name: "Verified",
  layers: [
    {
      id: "wording",
      type: "text",
      text: "Wedding invitation",
      x: 20,
      y: 30,
      w: 400,
      h: 50,
      font: "Manrope",
      size: 30,
      color: "#222222",
    },
  ],
  pages: [],
  fonts: [],
};
async function upload() {
  const id = randomUUID(),
    userId = randomUUID();
  ids.push(id);
  await pool.query(
    "INSERT INTO users(id,name,email,\"emailVerified\") VALUES($1,'Publication fixture',$2,true)",
    [userId, `${id}@example.invalid`],
  );
  const categoryId = (
    await pool.query("SELECT id FROM product_categories WHERE slug='wedding'")
  ).rows[0].id;
  const bytes = Buffer.alloc(42);
  bytes.write("8BPS");
  bytes.writeUInt16BE(1, 4);
  bytes.writeUInt16BE(3, 12);
  bytes.writeUInt32BE(600, 14);
  bytes.writeUInt32BE(900, 18);
  bytes.writeUInt16BE(8, 22);
  bytes.writeUInt16BE(3, 24);
  // Each fixture's complete source digest is distinct.
  bytes.writeUInt32BE(ids.length, 38);
  await startTemplate(pool, userId, storage, {
    id,
    name: "Publication wedding " + id,
    price: "49.00",
    categoryId,
    filename: "source.psd",
    bytes: bytes.length,
  });
  await putTemplatePart(pool, userId, storage, id, 0, {
    base64: bytes.toString("base64"),
    sha256: digest(bytes),
  });
  const completed = await completeTemplate(pool, userId, storage, id);
  return { id, userId, bytes, productId: completed.productId };
}
test("prepare exact-source reuse then publish exposes category, price and editable document atomically and idempotently", async () => {
  const f = await upload();
  assert(
    !(await publicCatalogue(pool, 1, "wedding")).products.some(
      (p) => p.id === f.productId,
    ),
  );
  await assert.rejects(publishTemplate(pool, f.id, "0".repeat(64)), {
    status: 409,
  });
  const known = (
    await pool.query(
      "SELECT id,metadata FROM products WHERE status='active' AND legacy_design_id IS NOT NULL LIMIT 1",
    )
  ).rows[0];
  const revision = "publication-fixture-" + randomUUID();
  await editor.query(
    "INSERT INTO product_template_revisions(product_id,revision,document,assets,source_archive) VALUES($1,$2,$3,$4,$5)",
    [
      known.id,
      revision,
      JSON.stringify(doc),
      JSON.stringify({}),
      JSON.stringify({ sourceSha256: digest(f.bytes) }),
    ],
  );
  await editor.query(
    "UPDATE products SET metadata=metadata||jsonb_build_object('templateRevision',$2::text),preview_image='/assets/test-preview.webp' WHERE id=$1",
    [known.id, revision],
  );
  await prepareTemplate(pool, storage, f.id);
  const listed = (
    await listTemplates(pool, new URLSearchParams(), f.userId)
  ).templates.find((t) => t.id === f.id);
  assert.equal(listed.status, "ready");
  assert.match(await templatePreview(pool, f.id), /Wedding invitation/);
  assert(
    !(await storefrontCatalogue(pool)).products.some(
      (p) => p.catalogProductId === f.productId,
    ),
  );
  await assert.rejects(publishTemplate(pool, f.id, "f".repeat(64)), {
    status: 409,
  });
  await Promise.all([
    publishTemplate(pool, f.id, listed.revision),
    publishTemplate(pool, f.id, listed.revision),
  ]);
  const published = (await storefrontCatalogue(pool)).products.find(
    (p) => p.catalogProductId === f.productId,
  )!;
  assert(published);
  assert.equal(published.price, 49);
  assert.deepEqual(published.categories, ["wedding"]);
  assert.equal(published.templateDocument?.design, published.id);
  assert.equal(
    (await checkoutProducts(pool, [published.id]))[0].unitAmount,
    4900,
  );
  assert.equal(
    (
      await pool.query(
        "SELECT count(*)::int AS n FROM product_template_revisions WHERE product_id=$1",
        [f.productId],
      )
    ).rows[0].n,
    1,
  );
  assert(
    (await publicCatalogue(pool, 1, "wedding")).products.some(
      (p) => p.id === f.productId,
    ),
  );
  assert(
    !(await publicCatalogue(pool, 1, "birthday")).products.some(
      (p) => p.id === f.productId,
    ),
  );
  await assert.rejects(
    pool.query("UPDATE products SET status='draft' WHERE id=$1", [f.productId]),
    /permission denied/,
  );
  assert.equal(
    (await listTemplates(pool, new URLSearchParams(), f.userId)).templates.find(
      (t) => t.id === f.id,
    ).status,
    "published",
  );
});
test("corrupt source and unprepared templates remain private; unpublished artwork requires admin access", async () => {
  const f = await upload();
  const image = Buffer.from("test-derived-artwork"),
    hash = digest(image);
  await storage.putDerived(f.id, hash, image);
  const asset = {
    sha256: hash,
    bytes: image.length,
    mimeType: "image/webp",
    uploadId: f.id,
    storageScope: storage.scope,
    url: `/assets/admin-templates/${f.id}/${hash}.webp`,
  };
  await pool.query(
    "UPDATE admin_template_uploads SET preparation=$2 WHERE id=$1",
    [
      f.id,
      JSON.stringify({
        revision: "b".repeat(64),
        document: doc,
        assets: { [hash]: asset },
        preview: asset.url,
      }),
    ],
  );
  assert.equal(await derivedAssetBytes(pool, config, f.id, hash), null);
  assert.deepEqual(
    (await derivedAssetBytes(pool, config, f.id, hash, true))?.body,
    image,
  );
  await pool.query(
    "UPDATE admin_template_uploads SET preparation=NULL,parts=jsonb_set(parts,'{0,sha256}',to_jsonb($2::text)) WHERE id=$1",
    [f.id, "0".repeat(64)],
  );
  await assert.rejects(prepareTemplate(pool, storage, f.id), /integrity/);
  assert.equal(
    (await pool.query("SELECT status FROM products WHERE id=$1", [f.productId]))
      .rows[0].status,
    "draft",
  );
});
