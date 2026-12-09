import { freezeBasicDocuments } from "./template-snapshots";
import type { Pool } from "pg";
import { checkoutProducts, storefrontCatalogue } from "./catalogue";
import { BackendError } from "../environment";
import { transaction } from "../database/pool";
import { validatePersonalization } from "./personalization";
import {
  cartItemSchema as itemSchema,
  cartWriteSchema as cartSchema,
  cartMutationSchema as mutationSchema,
  requestSchemas,
} from "../api/contracts.js";

export async function checkoutCartItems(
  pool: Pool,
  userId: string,
  input: unknown,
) {
  const selection = requestSchemas.paymentOrder.shape.items.safeParse(input);
  if (
    !selection.success ||
    new Set(selection.data.map((item) => item.id)).size !==
      selection.data.length
  )
    throw new BackendError("Invalid checkout selection.", 400, "INVALID_CART");

  return transaction(pool, async (client) => {
    const cart = await client.query(
      "SELECT id FROM carts WHERE user_id=$1 FOR UPDATE",
      [userId],
    );
    const { rows } = await client.query(
      "SELECT item_id,snapshot FROM cart_items WHERE cart_id=$1 ORDER BY item_id",
      [cart.rows[0]?.id ?? null],
    );
    const requested = new Map(
      selection.data.map((item) => [item.id, item.updatedAt]),
    );
    if (
      rows.length !== requested.size ||
      rows.some((row) => requested.get(row.item_id) !== row.snapshot.updatedAt)
    )
      throw new BackendError(
        "Your cart changed. Review your saved invitations before paying.",
        409,
        "CART_CONFLICT",
      );

    const items = await freezeBasicDocuments(
      client,
      rows.map((row) => itemSchema.parse(row.snapshot)),
      true,
    );
    return items.map((item) => {
      if (!item.document)
        throw new BackendError(
          "Reopen and save this invitation before paying so its complete layout is preserved.",
          409,
          "INVALID_CART",
        );
      return validatePersonalization(item);
    });
  });
}

export async function getCart(pool: Pool, userId: string) {
  const { rows } = await pool.query(
    `SELECT c.revision,coalesce(jsonb_agg(i.snapshot ORDER BY i.updated_at DESC) FILTER(WHERE i.item_id IS NOT NULL),'[]'::jsonb) AS items
 FROM carts c LEFT JOIN cart_items i ON i.cart_id=c.id WHERE c.user_id=$1 GROUP BY c.id`,
    [userId],
  );
  const cart = rows[0] || { revision: 0, items: [] };
  cart.items = await freezeBasicDocuments(pool, cart.items, true);
  if (!cart.items.length) return { ...cart, userId, products: [] };
  const catalogue = await storefrontCatalogue(
    pool,
    1,
    cart.items.map((item: { design: number }) => item.design),
    // Saved documents own the preview. Only old, unresolved items need the
    // catalogue template; avoid sending a second full document on every read.
    cart.items.some((item: { document?: unknown }) => !item.document),
  );
  return { ...cart, userId, products: catalogue.products };
}

export async function mutateCartItem(
  pool: Pool,
  userId: string,
  id: string,
  method: "PUT" | "DELETE",
  input: unknown,
) {
  const parsed = mutationSchema.safeParse(input);
  if (
    !/^[a-zA-Z0-9-]{1,80}$/.test(id) ||
    !parsed.success ||
    (method === "PUT" && parsed.data.item?.id !== id)
  )
    throw new BackendError("Invalid invitation update.", 400, "INVALID_CART");
  const { item, expectedUpdatedAt } = parsed.data;
  await transaction(pool, async (client) => {
    await client.query(
      "INSERT INTO carts(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING",
      [userId],
    );
    const cart = (
      await client.query("SELECT id FROM carts WHERE user_id=$1 FOR UPDATE", [
        userId,
      ])
    ).rows[0];
    const previous = (
      await client.query(
        "SELECT snapshot FROM cart_items WHERE cart_id=$1 AND item_id=$2",
        [cart.id, id],
      )
    ).rows[0]?.snapshot;
    if (method === "DELETE" && !previous) return; // Safe retry of an already-completed removal.
    if ((previous?.updatedAt ?? null) !== expectedUpdatedAt)
      throw new BackendError(
        "This invitation changed or was removed on another device. Reopen it from your cart before saving.",
        409,
        "CART_CONFLICT",
      );
    if (method === "DELETE") {
      await client.query(
        "DELETE FROM cart_items WHERE cart_id=$1 AND item_id=$2",
        [cart.id, id],
      );
    } else {
      if (
        !item ||
        (item.origin === "basic" &&
          (!item.basic || typeof item.basic !== "object")) ||
        (item.origin === "studio" &&
          (!item.document || typeof item.document !== "object"))
      )
        throw new BackendError(
          "Invitation personalization is missing.",
          400,
          "INVALID_CART",
        );
      const product = (await checkoutProducts(client, [item.design]))[0];
      if (!product)
        throw new BackendError(
          "This invitation is no longer available.",
          400,
          "INVALID_CART",
        );
      if (!previous) {
        const count = (
          await client.query(
            "SELECT count(*)::int AS n FROM cart_items WHERE cart_id=$1",
            [cart.id],
          )
        ).rows[0].n;
        if (count >= 5)
          throw new BackendError(
            "Your cart can hold up to five invitations.",
            400,
            "CART_FULL",
          );
      }
      const [frozen] = await freezeBasicDocuments(client, [item]);
      const snapshot: Record<string, unknown> = {
        ...item,
        ...validatePersonalization(frozen),
        updatedAt: Math.max(Date.now(), (previous?.updatedAt || 0) + 1),
      };
      delete snapshot.cartRevision;
      delete snapshot.languageDrafts;
      await client.query(
        `INSERT INTO cart_items(cart_id,item_id,product_id,snapshot,catalog_product_id,variant_id)
        VALUES($1,$2,$3,$4::jsonb,$5,$6) ON CONFLICT(cart_id,item_id) DO UPDATE SET
        product_id=excluded.product_id,snapshot=excluded.snapshot,catalog_product_id=excluded.catalog_product_id,
        variant_id=excluded.variant_id,updated_at=now()`,
        [
          cart.id,
          id,
          item.design,
          JSON.stringify(snapshot),
          product.catalogProductId,
          product.variantId,
        ],
      );
    }
    await client.query(
      "UPDATE carts SET revision=revision+1,updated_at=now() WHERE id=$1",
      [cart.id],
    );
  });
  return getCart(pool, userId);
}
export async function saveCart(pool: Pool, userId: string, input: unknown) {
  const parsed = cartSchema.safeParse(input);
  if (!parsed.success)
    throw new BackendError(
      "Your cart is invalid or exceeds five invitations.",
      400,
      "INVALID_CART",
    );
  const { revision, items } = parsed.data;
  if (
    new Set(items.map((i) => i.id)).size !== items.length ||
    items.some(
      (i) =>
        (i.origin === "basic" && (!i.basic || typeof i.basic !== "object")) ||
        (i.origin === "studio" &&
          (!i.document || typeof i.document !== "object")),
    )
  )
    throw new BackendError(
      "One of these invitations is unavailable or invalid.",
      400,
      "INVALID_CART",
    );
  return transaction(pool, async (client) => {
    const products = await checkoutProducts(
      client,
      items.map((item) => item.design),
    );
    if (items.some((item) => !products.some((p) => p.id === item.design)))
      throw new BackendError(
        "One of these invitations is no longer available.",
        400,
        "INVALID_CART",
      );
    await client.query(
      "INSERT INTO carts(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING",
      [userId],
    );
    const { rows } = await client.query(
      "SELECT id,revision FROM carts WHERE user_id=$1 FOR UPDATE",
      [userId],
    );
    const cart = rows[0];
    if (cart.revision !== revision)
      throw new BackendError(
        "Your cart changed on another device. Reload it before saving again; your local edits are still here.",
        409,
        "CART_CONFLICT",
      );
    const previous = await client.query(
      "SELECT item_id,snapshot FROM cart_items WHERE cart_id=$1",
      [cart.id],
    );
    const previousVersions = new Map(
      previous.rows.map((row) => [row.item_id, row.snapshot.updatedAt]),
    );
    const frozenItems = await freezeBasicDocuments(client, items);
    const snapshots = frozenItems.map((item) => {
      const snapshot: Record<string, unknown> = {
        ...validatePersonalization(item),
        updatedAt: Math.max(
          Date.now(),
          (previousVersions.get(item.id) || 0) + 1,
        ),
      };
      delete snapshot.cartRevision;
      delete snapshot.languageDrafts;
      return snapshot;
    });
    const productIndex = new Map(
      products.map((product) => [product.id, product]),
    );
    await client.query("DELETE FROM cart_items WHERE cart_id=$1", [cart.id]);
    for (const item of snapshots) {
      const product = productIndex.get(item.design as number)!;
      await client.query(
        "INSERT INTO cart_items(cart_id,item_id,product_id,snapshot,catalog_product_id,variant_id) VALUES($1,$2,$3,$4::jsonb,$5,$6)",
        [
          cart.id,
          item.id,
          item.design,
          JSON.stringify(item),
          product.catalogProductId,
          product.variantId,
        ],
      );
    }
    await client.query(
      "UPDATE carts SET revision=revision+1,updated_at=now() WHERE id=$1",
      [cart.id],
    );
    return { revision: cart.revision + 1, items: snapshots };
  });
}
