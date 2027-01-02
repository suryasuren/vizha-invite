import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID, randomInt } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import { createPool, transaction } from "../../src/server/database/pool";
import {
  checkoutProducts,
  publicCatalogue,
} from "../../src/server/commerce/catalogue";
import {
  allocateMinorUnits,
  recordFinancials,
} from "../../src/server/commerce/financials";
import { productMetrics } from "../../src/server/commerce/metrics";
import { commerceHooks } from "../../src/server/commerce/orders";
import {
  getCart,
  saveCart,
  mutateCartItem,
  checkoutCartItems,
} from "../../src/server/commerce/cart";
import { readFile } from "node:fs/promises";
import { prepareOrder } from "../../src/server/payments/service.js";
import { contractJSON } from "../../src/server/api/contracts.js";

if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  new URL(process.env.STAGING_DATABASE_URL!).pathname !==
    "/" + testDatabaseName()
)
  throw Error("Isolated local test database required.");

test("catalogue, authoritative pricing and product reporting", async (t) => {
  const config = backendConfig(),
    pool = createPool(config),
    editor = createPool(config, true);
  const userId = randomUUID(),
    suffix = randomUUID().replaceAll("-", "");
  const designA = randomInt(100000, 1000000000),
    designB = designA + 1;
  const hooks = commerceHooks(pool);
  try {
    await pool.query(
      'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [userId, "Catalogue Test", `${suffix}@example.com`],
    );
    const products = [];
    for (const [design, price] of [
      [designA, 101],
      [designB, 202],
    ]) {
      const p = (
        await editor.query(
          `INSERT INTO products(legacy_design_id,type_id,code,slug,name,status)
        SELECT $1,id,$2,$3,'Catalogue fixture','active' FROM product_types WHERE code='digital-e-invitation' RETURNING id`,
          [
            design,
            `TEST-${design}-${suffix.toUpperCase()}`,
            `test-${design}-${suffix}`,
          ],
        )
      ).rows[0];
      const v = (
        await editor.query(
          "INSERT INTO product_variants(product_id,sku,name,is_default,unit_amount) VALUES($1,$2,'Default',true,$3) RETURNING id",
          [p.id, `SKU-${design}-${suffix.toUpperCase()}`, price],
        )
      ).rows[0];
      products.push({ ...p, variantId: v.id, design });
    }
    const [a, b] = products;
    const cartItem = (id: string, design = designA) => ({
      version: 1,
      id,
      design,
      language: "ta",
      origin: "basic",
      basic: { name: "Original" },
      updatedAt: Date.now(),
    });
    const metrics = async (mode: "test" | "live" = "test", id = a.id) =>
      (await productMetrics(pool, mode, 1, id)).products[0];

    await t.test(
      "taxonomy expands as rows and supports multiple categories; public results omit business metrics",
      async () => {
        for (const name of ["occasion-a", "occasion-b"]) {
          const c = (
            await editor.query(
              "INSERT INTO product_categories(slug,name) VALUES($1,$2) RETURNING id",
              [`${name}-${suffix}`, name],
            )
          ).rows[0];
          await editor.query(
            "INSERT INTO product_category_links VALUES($1,$2)",
            [a.id, c.id],
          );
        }
        const list = await publicCatalogue(pool, 1, `occasion-a-${suffix}`);
        assert.equal(list.products.length, 1);
        assert.equal(list.products[0].categories.length, 2);
        assert(!("completedPurchases" in list.products[0]));
        assert.equal(
          (await pool.query("SELECT count(*)::int AS n FROM product_types"))
            .rows[0].n,
          4,
        );
        await assert.rejects(
          pool.query("UPDATE products SET status='archived' WHERE id=$1", [
            a.id,
          ]),
        );
        await assert.rejects(
          pool.query("UPDATE product_variants SET unit_amount=1 WHERE id=$1", [
            a.variantId,
          ]),
        );
        const rls = await pool.query(
          "SELECT bool_and(relrowsecurity) AS enabled FROM pg_class WHERE oid=ANY($1::regclass[])",
          [
            [
              "products",
              "product_types",
              "product_categories",
              "product_category_links",
              "product_variants",
              "order_item_financials",
            ],
          ],
        );
        assert.equal(rls.rows[0].enabled, true);
      },
    );
    await t.test(
      "checkout ignores submitted price and identifiers, rejects archived and future products",
      async () => {
        const product = (await checkoutProducts(pool, [designA]))[0];
        const payload = {
          items: [
            {
              ...cartItem("priced"),
              price: 0.01,
              unitAmount: 1,
              catalogProductId: b.id,
            },
          ],
          details: {
            name: "Buyer",
            email: `${suffix}@example.com`,
            phone: "9876543210",
            country: "IN",
            state: "Tamil Nadu",
          },
        };
        const order = prepareOrder(payload, [product]);
        assert.equal(order.items[0].unitAmount, 101);
        assert.equal(order.items[0].catalogProductId, a.id);
        await editor.query(
          "UPDATE products SET status='archived' WHERE id=$1",
          [a.id],
        );
        assert.equal((await checkoutProducts(pool, [designA])).length, 0);
        await assert.rejects(
          saveCart(pool, userId, {
            revision: 0,
            items: [cartItem("archived")],
          }),
        );
        await editor.query(
          "UPDATE products SET status='active',type_id=(SELECT id FROM product_types WHERE code='printed-card') WHERE id=$1",
          [a.id],
        );
        assert.equal((await checkoutProducts(pool, [designA])).length, 0);
        await editor.query(
          "UPDATE products SET type_id=(SELECT id FROM product_types WHERE code='digital-e-invitation') WHERE id=$1",
          [a.id],
        );
      },
    );
    await t.test(
      "integer allocations exactly reconcile odd paise and discounts",
      () => {
        assert.deepEqual(allocateMinorUnits(1, [101, 202]), [0, 1]);
        assert.deepEqual(allocateMinorUnits(54, [101, 201]), [18, 36]);
        assert.deepEqual(allocateMinorUnits(0, [0, 0]), [0, 0]);
        assert.throws(() => allocateMinorUnits(1, [0, 0]));
        const allocated = allocateMinorUnits(
          2147483647,
          [2147483647, 2147483646],
        );
        assert.equal(
          allocated.reduce((x, y) => x + y, 0),
          2147483647,
        );
      },
    );
    await t.test(
      "database item writes preserve personalized pages, reject stale edits, and never cross owners",
      async () => {
        const customer = randomUUID(),
          other = randomUUID(),
          id = randomUUID();
        for (const value of [customer, other])
          await pool.query(
            'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
            [value, "Cart Test", `${value}@example.com`],
          );
        const item = {
          ...cartItem(id),
          basic: { people: ["அருண்", "Nila"], place: "Chennai" },
        };
        const initial = await mutateCartItem(pool, customer, id, "PUT", {
          item,
          expectedUpdatedAt: null,
        });
        assert.deepEqual(initial.items[0].basic, item.basic);
        const wire = await contractJSON("cart", initial).json();
        assert.equal(wire.products[0].template, null);
        await assert.rejects(
          checkoutCartItems(pool, customer, initial.items),
          /complete layout/,
        );
        assert(initial.items[0].updatedAt > 0);
        assert.deepEqual((await getCart(pool, other)).items, []);
        await mutateCartItem(pool, other, id, "DELETE", {
          expectedUpdatedAt: initial.items[0].updatedAt,
        });
        assert.equal((await getCart(pool, customer)).items.length, 1);
        const edits = await Promise.allSettled(
          ["First edit", "Second edit"].map((name) =>
            mutateCartItem(pool, customer, id, "PUT", {
              item: { ...item, basic: { people: [name] } },
              expectedUpdatedAt: initial.items[0].updatedAt,
            }),
          ),
        );
        assert.equal(
          edits.filter((result) => result.status === "fulfilled").length,
          1,
        );
        assert.equal(
          edits.filter((result) => result.status === "rejected").length,
          1,
        );
        const document = JSON.parse(
          await readFile(
            "tests/fixtures/invitation-legacy/template.json",
            "utf8",
          ),
        );
        document.design = designA;
        const text = document.layers.find(
          (layer: { type: string }) => layer.type === "text",
        );
        text.text = "Personalized studio wording";
        const current = (await getCart(pool, customer)).items[0];
        const saved = await mutateCartItem(pool, customer, id, "PUT", {
          item: { ...item, origin: "studio", document },
          expectedUpdatedAt: current.updatedAt,
        });
        assert(
          saved.items[0].document.layers.some(
            (layer: { text?: string }) =>
              layer.text === "Personalized studio wording",
          ),
        );
        assert.equal(saved.items[0].document.pages.length, 1);
        const purchased = await checkoutCartItems(pool, customer, [
          { ...saved.items[0], design: designB, document: { invalid: true } },
        ]);
        assert.deepEqual(
          JSON.parse(JSON.stringify(purchased[0].document)),
          saved.items[0].document,
        );
        assert.equal(purchased[0].design, designA);
        for (const selection of [
          [],
          [saved.items[0], saved.items[0]],
          [{ id, updatedAt: "invalid" }],
          [{ id: "missing", updatedAt: saved.items[0].updatedAt }],
          [{ id, updatedAt: initial.items[0].updatedAt }],
        ])
          await assert.rejects(checkoutCartItems(pool, customer, selection));
        await assert.rejects(
          checkoutCartItems(pool, other, saved.items),
          /cart changed/,
        );
        await assert.rejects(
          mutateCartItem(pool, customer, id, "PUT", {
            item: {
              ...item,
              origin: "studio",
              document: { ...document, design: designB },
            },
            expectedUpdatedAt: saved.items[0].updatedAt,
          }),
        );
        await assert.rejects(
          mutateCartItem(pool, customer, id, "PUT", {
            item: {
              ...item,
              origin: "studio",
              document: { ...document, temporary: "blob:browser-only" },
            },
            expectedUpdatedAt: saved.items[0].updatedAt,
          }),
        );
        const bulk = await saveCart(pool, customer, {
          revision: saved.revision,
          items: saved.items,
        });
        assert(Number(bulk.items[0].updatedAt) > saved.items[0].updatedAt);
        await assert.rejects(
          checkoutCartItems(pool, customer, saved.items),
          /cart changed/,
        );
        await assert.rejects(
          mutateCartItem(pool, customer, id, "DELETE", {
            expectedUpdatedAt: saved.items[0].updatedAt,
          }),
        );
        await mutateCartItem(pool, customer, id, "DELETE", {
          expectedUpdatedAt: bulk.items[0].updatedAt,
        });
        await assert.rejects(
          mutateCartItem(pool, customer, id, "PUT", {
            item,
            expectedUpdatedAt: saved.items[0].updatedAt,
          }),
        );
        assert.deepEqual((await getCart(pool, customer)).items, []);
        await assert.rejects(
          checkoutCartItems(pool, customer, bulk.items),
          /cart changed/,
        );
      },
    );
    await t.test(
      "item writes create the cart once, bump its revision, and stop at five invitations",
      async () => {
        const customer = randomUUID();
        await pool.query(
          'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
          [customer, "Cart Limit", `${customer}@example.com`],
        );
        const add = (id: string) =>
          mutateCartItem(pool, customer, id, "PUT", {
            item: cartItem(id),
            expectedUpdatedAt: null,
          });
        // Two first writes race to create the same cart; both must land.
        const first = await Promise.all([add("one"), add("two")]);
        const cart = await getCart(pool, customer);
        assert.equal(cart.items.length, 2);
        assert.equal(cart.revision, 2);
        assert(first.every((result) => result.items.length >= 1));
        for (const id of ["three", "four", "five"]) await add(id);
        await assert.rejects(add("six"), /up to five/);
        const full = await getCart(pool, customer);
        assert.equal(full.items.length, 5);
        assert.equal(full.revision, 5);
        const removed = await mutateCartItem(pool, customer, "one", "DELETE", {
          expectedUpdatedAt: full.items.find(
            (item: { id: string }) => item.id === "one",
          ).updatedAt,
        });
        assert.equal(removed.items.length, 4);
        assert.equal(removed.revision, 6);
        const missing = await mutateCartItem(pool, customer, "one", "DELETE", {
          expectedUpdatedAt: null,
        });
        assert.equal(missing.revision, 6);
        assert.equal((await add("six")).items.length, 5);
        // Leave no saved cart behind for the product metrics checks below.
        await pool.query("DELETE FROM users WHERE id=$1", [customer]);
      },
    );
    const itemA = cartItem("first"),
      itemB = cartItem("second", designB);
    const record = {
      userId,
      orderId: `order_${suffix}`,
      receipt: `catalogue_${suffix}`,
      mode: "test",
      currency: "INR",
      totals: { subtotal: 303, discount: 1, tax: 54, total: 356 },
      details: {},
      items: [
        { ...itemA, name: "Original A", unitAmount: 101, quantity: 1 },
        { ...itemB, name: "Original B", unitAmount: 202, quantity: 1 },
      ],
    };
    const payment = {
      id: `pay_${suffix}`,
      amount: 356,
      currency: "INR",
      method: "upi",
      status: "captured",
    };
    await t.test(
      "distinct saved carts, failed attempts and duplicate captures produce correct metrics",
      async () => {
        const cart = await getCart(pool, userId);
        await saveCart(pool, userId, {
          revision: cart.revision,
          items: [itemA, itemB, cartItem("third")],
        });
        assert.equal((await metrics()).savedCartUsers, "1");
        assert.equal((await metrics()).savedCartCopies, "2");
        await hooks.onOrder(record);
        await hooks.onReconciled(record, {
          status: "failed",
          payment: { ...payment, id: `pay_failed${suffix}`, status: "failed" },
        });
        assert.equal((await metrics()).completedPurchases, "0");
        const unpaidCart = await getCart(pool, userId);
        assert.equal(unpaidCart.items.length, 3);
        await Promise.all([
          hooks.onReconciled(record, { status: "paid", payment }),
          hooks.onReconciled(record, { status: "paid", payment }),
        ]);
        const m = await metrics();
        assert.equal(m.completedPurchases, "1");
        assert.equal(m.unitsPurchased, "1");
        assert.equal(m.revenueExcludingTaxBeforeRefunds, "101");
        assert.equal(m.collectedIncludingTax, "119");
        assert.equal(m.savedCartCopies, "1");
        const paidCart = await getCart(pool, userId);
        assert.deepEqual(
          paidCart.items.map((i: { id: string }) => i.id),
          ["third"],
        );
        assert.equal(paidCart.revision, unpaidCart.revision + 1);
        assert.equal((await metrics("live")).completedPurchases, "0");
        await hooks.onReconciled(record, {
          status: "failed",
          payment: { ...payment, status: "failed" },
        });
        assert.equal((await metrics()).completedPurchases, "1");
      },
    );
    await t.test(
      "price edits never rewrite purchases; financial records are immutable",
      async () => {
        await editor.query(
          "UPDATE product_variants SET unit_amount=99999 WHERE id=$1",
          [a.variantId],
        );
        await editor.query("UPDATE products SET name='New name' WHERE id=$1", [
          a.id,
        ]);
        const row = (
          await pool.query(
            "SELECT f.*,i.product_name FROM order_item_financials f JOIN order_items i ON i.id=f.order_item_id WHERE i.source_item_id='first' AND i.order_id=(SELECT id FROM orders WHERE provider_order_id=$1)",
            [record.orderId],
          )
        ).rows[0];
        assert.equal(row.unit_amount, 101);
        assert.equal(row.product_name, "Original A");
        await assert.rejects(
          pool.query(
            "UPDATE order_item_financials SET unit_amount=1 WHERE order_item_id=$1",
            [row.order_item_id],
          ),
        );
        await assert.rejects(
          editor.query(
            "UPDATE order_item_financials SET unit_amount=1 WHERE order_item_id=$1",
            [row.order_item_id],
          ),
        );
        assert.equal((await metrics()).revenueExcludingTaxBeforeRefunds, "101");
      },
    );
    await t.test(
      "partial/full refunds and stale events reconcile once without erasing purchases",
      async () => {
        await hooks.onReconciled(record, {
          status: "refunded",
          payment: { ...payment, amount_refunded: 101 },
        });
        const ma = await metrics(),
          mb = await metrics("test", b.id);
        assert.equal(
          Number(ma.allocatedRefundsIncludingTax) +
            Number(mb.allocatedRefundsIncludingTax),
          101,
        );
        await hooks.onReconciled(record, { status: "paid", payment });
        assert.equal(
          (await metrics()).allocatedRefundsIncludingTax,
          ma.allocatedRefundsIncludingTax,
        );
        await hooks.onReconciled(record, {
          status: "refunded",
          payment: { ...payment, status: "refunded", amount_refunded: 356 },
        });
        assert.equal((await metrics()).netCollectedIncludingTax, "0");
        assert.equal((await metrics()).completedPurchases, "1");
        await assert.rejects(
          hooks.onReconciled(record, { status: "refunded" }),
        );
      },
    );
    await t.test(
      "verified live capture removes only purchased saved copies",
      async () => {
        const cart = await getCart(pool, userId);
        await saveCart(pool, userId, {
          revision: cart.revision,
          items: [itemA, itemB, cartItem("third")],
        });
        const live = {
          ...record,
          mode: "live",
          orderId: `order_live${suffix}`,
          receipt: `live_${suffix}`,
        };
        await hooks.onReconciled(live, {
          status: "paid",
          payment: { ...payment, id: `pay_live${suffix}` },
        });
        assert.deepEqual(
          (await getCart(pool, userId)).items.map((i: { id: string }) => i.id),
          ["third"],
        );
        assert.equal((await metrics("live")).completedPurchases, "1");
      },
    );
    await t.test(
      "later cart edits survive capture; ambiguous legacy prices are reported as missing",
      async () => {
        const later = {
          ...record,
          mode: "live",
          orderId: `order_later${suffix}`,
          receipt: `later_${suffix}`,
        };
        await hooks.onOrder(later);
        const cart = await getCart(pool, userId);
        await saveCart(pool, userId, {
          revision: cart.revision,
          items: [{ ...itemA, basic: { name: "Edited later" } }],
        });
        await hooks.onReconciled(later, {
          status: "paid",
          payment: { ...payment, id: `pay_later${suffix}` },
        });
        assert.equal(
          (await getCart(pool, userId)).items[0].basic.name,
          "Edited later",
        );
        const legacy = {
          ...record,
          orderId: `order_legacy${suffix}`,
          receipt: `legacy_${suffix}`,
          items: [
            { id: "old-a", design: designA, name: "Legacy A" },
            { id: "old-b", design: designB, name: "Legacy B" },
          ],
        };
        await hooks.onReconciled(legacy, {
          status: "paid",
          payment: { ...payment, id: `pay_legacy${suffix}` },
        });
        assert.equal((await metrics()).missingFinancialLines, "1");
        const orderId = (
          await pool.query("SELECT id FROM orders WHERE provider_order_id=$1", [
            legacy.orderId,
          ])
        ).rows[0].id;
        assert.equal(
          await transaction(pool, (client) =>
            recordFinancials(client, orderId),
          ),
          0,
        );
      },
    );
    for (const mode of ["test", "live"]) {
      await t.test(
        `${mode} capture preserves later edits and re-added copies`,
        async () => {
          let cart = await getCart(pool, userId);
          await saveCart(pool, userId, {
            revision: cart.revision,
            items: [itemA],
          });
          const checkout = {
            ...record,
            mode,
            orderId: `order_preserve${mode}${suffix}`,
            receipt: `preserve_${mode}_${suffix}`,
          };
          await hooks.onOrder(checkout);
          cart = await getCart(pool, userId);
          const laterItems = [
            { ...itemA, basic: { name: "Edited after checkout" } },
            itemB,
            cartItem("new-after-checkout"),
          ];
          await saveCart(pool, userId, {
            revision: cart.revision,
            items: laterItems,
          });
          const beforeCapture = await getCart(pool, userId);
          const state = {
            status: "paid",
            payment: { ...payment, id: `pay_preserve${mode}${suffix}` },
          };
          await hooks.onReconciled(checkout, state);
          await hooks.onReconciled(checkout, state);
          assert.deepEqual(await getCart(pool, userId), beforeCapture);
        },
      );
    }
  } finally {
    await editor.query(
      "UPDATE products SET status='archived' WHERE code LIKE 'TEST-%'",
    );
    await pool.end();
    await editor.end();
  }
});

test("product type numbers are independent, permanent and safe under concurrent creation", async () => {
  const editor = createPool(backendConfig(), true);
  const sql = `INSERT INTO products(type_id,name)
    SELECT id,'Numbering fixture' FROM product_types WHERE code=$1
    RETURNING code`;
  const issue = async (type: string) =>
    (await editor.query(sql, [type])).rows[0].code;
  try {
    // Other suites also publish designs in this disposable database.
    const prior = await editor.query(
      "SELECT left(code,6) AS prefix, max(right(code,4)::int) AS last FROM admin_template_codes GROUP BY 1",
    );
    const next = (prefix: string) => {
      const last = prior.rows.find((row) => row.prefix === prefix)?.last ?? 0;
      return prefix + String(last + 1).padStart(4, "0");
    };
    const printed = await Promise.all(
      Array.from({ length: 4 }, () => issue("printed-card")),
    );
    assert.deepEqual(printed.sort(), [
      "VI-02-0001",
      "VI-02-0002",
      "VI-02-0003",
      "VI-02-0004",
    ]);
    assert.equal(await issue("web-invitation"), "VI-04-0001");
    await editor.query("DELETE FROM products WHERE code='VI-02-0004'");
    assert.equal(await issue("printed-card"), "VI-02-0005");
    const imported = `INSERT INTO products(type_id,name,code,slug)
      SELECT id,'Imported',$1,lower($1) FROM product_types WHERE code='printed-card'
      ON CONFLICT(code) DO UPDATE SET name=excluded.name`;
    await editor.query(imported, ["VI-02-0005"]);
    await assert.rejects(editor.query(imported, ["VI-02-0004"]), {
      code: "23505",
    });
    await assert.rejects(
      editor.query(imported, ["VI-03-0001"]),
      /does not match/,
    );
    await assert.rejects(
      editor.query(
        "UPDATE products SET code='VI-02-0006' WHERE code='VI-02-0005'",
      ),
      /permanent/,
    );
    await editor.query(imported, ["VI-02-9999"]);
    await assert.rejects(issue("printed-card"), /range exhausted/);
    assert.equal(await issue("web-invitation"), "VI-04-0002");
    const client = await editor.connect();
    try {
      await client.query("BEGIN");
      for (const [type, code] of [
        ["digital-e-invitation", next("VI-01-")],
        ["video-invitation", next("VI-03-")],
      ]) {
        assert.equal((await client.query(sql, [type])).rows[0].code, code);
      }
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  } finally {
    await editor.end();
  }
});
