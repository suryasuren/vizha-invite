// Deleting and archiving templates on an isolated database: a template can be
// deleted only until it is published; after that it is archived, which takes
// it out of the catalogue but keeps it for customers who already have it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { randomUUID } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { publishTemplate } from "../../src/server/admin/publication";
import {
  startTemplate,
  putTemplatePart,
  completeTemplate,
  deleteTemplate,
  listTemplate,
  listTemplates,
} from "../../src/server/admin/templates";
import { digest, templateStorage } from "../../src/server/admin/storage";
import { requestTranslation } from "../../src/server/admin/translation-jobs";
import { storefrontCatalogue } from "../../src/server/commerce/catalogue";

const config = backendConfig();
assert.equal(new URL(config.databaseURL).pathname, `/${testDatabaseName()}`);
process.env.VIZHA_TEST_TRANSLATOR = "true";
const pool = createPool(config),
  storage = templateStorage(config);
const ids: string[] = [];
after(async () => {
  for (const id of ids) await storage.remove(id);
  storage.close();
  await pool.end();
});

const document = {
  version: 1,
  design: 1,
  language: "ta",
  width: 600,
  height: 900,
  name: "Lifecycle fixture",
  layers: [
    {
      id: "heading",
      type: "text",
      label: "Heading",
      text: "திருமண அழைப்பிதழ்",
      x: 20,
      y: 20,
      w: 500,
      h: 60,
      font: "Manrope",
      size: 30,
      color: "#222222",
    },
  ],
  pages: [],
  fonts: [],
};

/** A saved, prepared (not yet published) template, its admin and its code. */
async function prepared() {
  const id = randomUUID(),
    userId = randomUUID();
  ids.push(id);
  await pool.query(
    "INSERT INTO users(id,name,email,\"emailVerified\") VALUES($1,'Lifecycle fixture',$2,true)",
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
  bytes.writeUInt32BE(ids.length + 2000, 38);
  await startTemplate(pool, userId, storage, {
    id,
    name: "Lifecycle wedding " + id,
    price: "49.00",
    categoryId,
    filename: "source.psd",
    bytes: bytes.length,
  });
  await putTemplatePart(pool, userId, storage, id, 0, {
    base64: bytes.toString("base64"),
    sha256: digest(bytes),
  });
  const { productId } = await completeTemplate(pool, userId, storage, id);
  assert(productId, "A saved template has a catalogue product");
  const revision = digest(Buffer.from(randomUUID()));
  await pool.query(
    "UPDATE admin_template_uploads SET preparation=$2 WHERE id=$1",
    [
      id,
      JSON.stringify({
        revision,
        sourceSha256: digest(bytes),
        preview: "/assets/test-preview.webp",
        document,
        assets: {},
      }),
    ],
  );
  const code = (
    await pool.query("SELECT code FROM products WHERE id=$1", [productId])
  ).rows[0].code;
  return { id, productId, revision, code, userId };
}
const status = async (t: { id: string; userId: string; code: string }) =>
  (
    await listTemplates(pool, new URLSearchParams({ q: t.code }), t.userId)
  ).templates.find((row: { id: string }) => row.id === t.id)?.status;
const listed = async (code: string) =>
  (await storefrontCatalogue(pool, 1, undefined, false)).products.some(
    (p) => p.code === code,
  );

test("an unpublished template is deleted with its product, jobs, PSD and previews; its history stays", async () => {
  const t = await prepared();
  await requestTranslation(
    pool,
    t.id,
    "hi",
    { id: t.userId, email: "" },
    {
      start: false,
    },
  );
  const preview = Buffer.from("preview");
  await storage.putDerived(t.id, digest(preview), preview);
  await pool.query(
    "INSERT INTO admin_template_events(upload_id,language,action,actor,revision) VALUES($1,'hi','translated',$2,$3)",
    [t.id, t.userId, t.revision],
  );

  assert.deepEqual(await deleteTemplate(pool, storage, t.id, t.userId), {
    ok: true,
  });

  const count = async (sql: string, value: string) =>
    (await pool.query(sql, [value])).rowCount;
  assert.equal(
    await count("SELECT 1 FROM admin_template_uploads WHERE id=$1", t.id),
    0,
  );
  assert.equal(
    await count("SELECT 1 FROM products WHERE id=$1", t.productId),
    0,
  );
  assert.equal(
    await count(
      "SELECT 1 FROM product_variants WHERE product_id=$1",
      t.productId,
    ),
    0,
  );
  assert.equal(
    await count(
      "SELECT 1 FROM admin_translation_jobs WHERE upload_id=$1",
      t.id,
    ),
    0,
  );
  await assert.rejects(storage.read(t.id, 0));
  await assert.rejects(storage.readDerived(t.id, digest(preview)));
  const history = (
    await pool.query(
      "SELECT upload_id,action,actor,detail FROM admin_template_events WHERE upload_id IS NULL AND (detail->>'code'=$1 OR (action='translated' AND revision=$2)) ORDER BY id",
      [t.code, t.revision],
    )
  ).rows;
  assert.deepEqual(
    history.map((e) => [e.upload_id, e.action, e.actor]),
    [
      [null, "translated", t.userId],
      [null, "deleted", t.userId],
    ],
  );
  assert.equal(history[1].detail.name, "Lifecycle wedding " + t.id);
  await assert.rejects(deleteTemplate(pool, storage, t.id, t.userId), {
    status: 404,
  });
});

test("a published template cannot be deleted; archiving hides it from the catalogue but keeps it for customers, and restoring lists it again", async () => {
  const t = await prepared();
  await publishTemplate(pool, t.id, t.revision);
  assert.equal(await listed(t.code), true);

  await assert.rejects(deleteTemplate(pool, storage, t.id, t.userId), {
    status: 409,
    message: /Remove it from the catalogue instead/,
  });

  await listTemplate(pool, t.id, t.userId, false);
  await listTemplate(pool, t.id, t.userId, false);
  assert.equal(await status(t), "archived");
  assert.equal(await listed(t.code), false);
  const design = (
    await pool.query("SELECT legacy_design_id FROM products WHERE id=$1", [
      t.productId,
    ])
  ).rows[0].legacy_design_id;
  const kept = (await storefrontCatalogue(pool, 1, [design], false)).products;
  assert.equal(kept.length, 1);
  assert.equal(kept[0].available, false);

  await listTemplate(pool, t.id, t.userId, true);
  assert.equal(await status(t), "published");
  assert.equal(await listed(t.code), true);
  assert.deepEqual(
    (
      await pool.query(
        "SELECT action FROM admin_template_events WHERE upload_id=$1 ORDER BY id",
        [t.id],
      )
    ).rows.map((e) => e.action),
    ["archived", "restored"],
  );
  // Files stay: customers' invitations still use the published revision.
  assert(await storage.read(t.id, 0));
});

test("only a published template can be archived or restored", async () => {
  const t = await prepared();
  await assert.rejects(listTemplate(pool, t.id, t.userId, false), {
    status: 409,
  });
  await assert.rejects(listTemplate(pool, t.id, t.userId, true), {
    status: 409,
  });
  await assert.rejects(listTemplate(pool, randomUUID(), t.userId, false), {
    status: 404,
  });
  assert.equal(await status(t), "ready");
});
