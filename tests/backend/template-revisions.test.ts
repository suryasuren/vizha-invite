import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { freezeBasicDocuments } from "../../src/server/commerce/template-snapshots";
import { storefrontCatalogue } from "../../src/server/commerce/catalogue";
import { getCart } from "../../src/server/commerce/cart";

if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  new URL(process.env.STAGING_DATABASE_URL!).hostname !== "127.0.0.1" ||
  new URL(process.env.STAGING_DATABASE_URL!).pathname !==
    "/" + testDatabaseName()
)
  throw Error("Isolated local database required.");
test("template replacement preserves saved wording and old layouts without exposing the private master", async () => {
  const config = backendConfig(),
    pool = createPool(config),
    editor = createPool(config, true);
  const design = randomInt(100000, 1000000000),
    suffix = randomUUID(),
    user = randomUUID();
  let id: string | undefined;
  try {
    id = (
      await editor.query(
        `INSERT INTO products(legacy_design_id,type_id,code,slug,name,status,template_key,metadata)
   SELECT $1,id,upper($2),lower($2),'Revision fixture','active','test-template','{"templateRevision":"new-v2"}' FROM product_types WHERE code='digital-e-invitation' RETURNING id`,
        [design, `REV-${suffix}`],
      )
    ).rows[0].id;
    await editor.query(
      "INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount) VALUES($1,upper($2),'Default',true,24900)",
      [id, suffix],
    );
    const legacy = JSON.parse(
      await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
    );
    legacy.design = design;
    legacy.pages[0].design = design;
    const current = structuredClone(legacy);
    current.layers[0].x = 123;
    for (const [revision, doc] of [
      ["legacy-v1", legacy],
      ["new-v2", current],
    ])
      await editor.query(
        "INSERT INTO product_template_revisions(product_id,revision,document,assets,source_archive) VALUES($1,$2,$3,$4,$5)",
        [
          id,
          revision,
          doc,
          {},
          { bucket: "private-master", path: "secret-source.zip" },
        ],
      );
    const item = {
      design,
      origin: "basic",
      basic: { templateValues: { "p1-layer-14": "Personalized name" } },
    };
    const [old] = await freezeBasicDocuments(pool, [item], true),
      [fresh] = await freezeBasicDocuments(pool, [item]);
    assert.equal(
      (old as typeof old & { document: typeof legacy }).document.layers[0].x,
      legacy.layers[0].x,
    );
    assert.equal(
      (fresh as typeof fresh & { document: typeof legacy }).document.layers[0]
        .x,
      123,
    );
    assert.equal(
      (old as typeof old & { document: typeof legacy }).document.layers.find(
        (l: { id: string; text: string }) => l.id === "p1-layer-14",
      ).text,
      "Personalized name",
    );
    assert.equal(
      (old as typeof old & { document: typeof legacy }).document.pages.length,
      1,
    );
    assert.deepEqual((await freezeBasicDocuments(pool, [old]))[0], old);
    const catalogue = await storefrontCatalogue(pool, 1, [design]);
    assert.equal(
      (catalogue.products[0].templateDocument as typeof legacy).layers[0].x,
      123,
    );
    assert(!JSON.stringify(catalogue).includes("private-master"));
    assert(!JSON.stringify(catalogue).includes("secret-source.zip"));
    const summary = await storefrontCatalogue(pool, 1, [design], false);
    assert.equal(summary.products[0].templateDocument, null);
    assert.equal(summary.products[0].templateRevision, "new-v2");
    assert.deepEqual(summary.products[0], {
      ...catalogue.products[0],
      templateDocument: null,
    });
    assert(
      JSON.stringify(summary).length < JSON.stringify(catalogue).length / 2,
    );
    await editor.query(
      "INSERT INTO users(id,name,email,\"emailVerified\") VALUES($1,'Cart fixture',$2,true)",
      [user, `${user}@example.com`],
    );
    const cartId = (
      await editor.query("INSERT INTO carts(user_id) VALUES($1) RETURNING id", [
        user,
      ])
    ).rows[0].id;
    await editor.query(
      "INSERT INTO cart_items(cart_id,item_id,product_id,snapshot) VALUES($1,'saved',$2,$3)",
      [cartId, design, old],
    );
    const savedCart = await getCart(pool, user);
    assert.deepEqual(
      savedCart.items[0],
      old,
      "Saved wording and original layout remain authoritative",
    );
    assert.equal(
      savedCart.products[0].templateDocument,
      null,
      "Do not duplicate a full catalogue template beside the saved document",
    );
    assert.equal(savedCart.products[0].unitAmount, 24900);
    assert.equal(savedCart.products[0].available, true);
    const previousBody = { ...savedCart, products: catalogue.products };
    assert(
      Buffer.byteLength(JSON.stringify(savedCart)) <
        Buffer.byteLength(JSON.stringify(previousBody)) * 0.7,
    );
    // Older non-document templates still use the existing catalogue fallback.
    const unresolved = {
      design,
      origin: "basic",
      basic: { people: ["Saved name"] },
    };
    await editor.query("UPDATE cart_items SET snapshot=$2 WHERE cart_id=$1", [
      cartId,
      unresolved,
    ]);
    const oldCart = await getCart(pool, user);
    assert.deepEqual(oldCart.items[0], unresolved);
    assert.deepEqual(
      oldCart.products[0].templateDocument,
      catalogue.products[0].templateDocument,
    );
    await assert.rejects(
      pool.query(
        "UPDATE product_template_revisions SET document=$1 WHERE product_id=$2",
        [legacy, id],
      ),
      /permission denied/,
    );
  } finally {
    await editor.query("DELETE FROM users WHERE id=$1", [user]);
    if (id) {
      await editor.query(
        "DELETE FROM product_template_revisions WHERE product_id=$1",
        [id],
      );
      await editor.query("DELETE FROM product_variants WHERE product_id=$1", [
        id,
      ]);
      await editor.query("DELETE FROM products WHERE id=$1", [id]);
    }
    await pool.end();
    await editor.end();
  }
});
