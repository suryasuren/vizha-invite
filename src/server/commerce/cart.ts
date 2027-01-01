import { freezeBasicDocuments } from "./template-snapshots";
import type { Pool } from "pg";
import { videoOrderInput } from "./video-wording";
import { adminResponseSchemas } from "../admin/contracts.js";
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
    const products = await checkoutProducts(
      client,
      items.map((item) => item.design),
    );
    const videos = items.filter((item) => item.origin === "video");
    if (videos.length) {
      const { rows: forms } = await client.query(
        `SELECT p.id, d.metadata->'form' AS form FROM admin_video_publications p
         JOIN admin_video_drafts d ON d.id=p.draft_id AND d.storage_scope=p.storage_scope
          AND d.proof_id=p.proof_id AND d.template_key=p.template_key
         WHERE p.id=ANY($1::uuid[]) AND p.published_at IS NOT NULL AND p.withdrawn_at IS NULL
           AND p.rights_confirmed AND d.state='ready' AND d.metadata->>'locale'='en-IN'`,
        [videos.map((item) => item.videoId)],
      );
      for (const item of videos) {
        const form = adminResponseSchemas.adminVideoDetail.safeParse(
          forms.find((row) => row.id === item.videoId)?.form,
        );
        if (!form.success)
          throw new BackendError(
            "Reopen this video invitation before paying.",
            409,
            "INVALID_CART",
          );
        videoOrderInput(form.data, item.fields);
      }
    }
    return items.map((item) => {
      const product = products.find(
        (candidate) => candidate.id === item.design,
      );
      if (!product)
        throw new BackendError(
          "This invitation is no longer available.",
          409,
          "INVALID_CART",
        );
      if (item.origin === "video") {
        if (
          product.format !== "video-invitation" ||
          item.videoId !== product.videoId
        )
          throw new BackendError(
            "Reopen this video invitation before paying.",
            409,
            "INVALID_CART",
          );
        if (
          item.language !== "en" ||
          (item.fontStyle || "template") !== "template"
        )
          throw new BackendError(
            "Final video delivery currently supports English with the template lettering.",
            400,
            "INVALID_CART",
          );
        return item;
      }
      if (product.format !== "digital-e-invitation" || !item.document)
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
    cart.items.some((item: { document?: unknown }) => !item.document),
  );
  return { ...cart, userId, products: catalogue.products };
}

const bumpRevision =
  "UPDATE carts SET revision=revision+1,updated_at=now() WHERE id=$1";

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
    // Each statement is a database round trip, so related steps are combined.
    // The conflict upsert creates the cart if needed and locks its row, as
    // FOR UPDATE did, serializing concurrent edits to the same cart.
    const cart = (
      await client.query(
        `INSERT INTO carts(user_id) VALUES($1)
         ON CONFLICT(user_id) DO UPDATE SET user_id=excluded.user_id RETURNING id`,
        [userId],
      )
    ).rows[0];
    const state = (
      await client.query(
        `SELECT (SELECT snapshot FROM cart_items WHERE cart_id=$1 AND item_id=$2) AS snapshot,
         (SELECT count(*)::int FROM cart_items WHERE cart_id=$1) AS n`,
        [cart.id, id],
      )
    ).rows[0];
    const previous = state.snapshot;
    if (method === "DELETE" && !previous) return;
    if ((previous?.updatedAt ?? null) !== expectedUpdatedAt)
      throw new BackendError(
        "This invitation changed or was removed on another device. Reopen it from your cart before saving.",
        409,
        "CART_CONFLICT",
      );
    if (method === "DELETE") {
      await client.query(
        `WITH removed AS (DELETE FROM cart_items WHERE cart_id=$1 AND item_id=$2)
         ${bumpRevision}`,
        [cart.id, id],
      );
    } else {
      if (
        !item ||
        (item.origin === "basic" &&
          (!item.basic || typeof item.basic !== "object")) ||
        (item.origin === "studio" &&
          (!item.document || typeof item.document !== "object")) ||
        (item.origin === "video" &&
          (!item.videoId ||
            !item.fields ||
            typeof item.fields !== "object" ||
            item.document ||
            item.basic))
      )
        throw new BackendError(
          "Invitation personalization is missing.",
          400,
          "INVALID_CART",
        );
      if (
        item.origin === "video" &&
        (item.language !== "en" ||
          (item.fontStyle || "template") !== "template")
      )
        throw new BackendError(
          "Final video delivery currently supports English with the template lettering.",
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
      if (
        (item.origin === "video" &&
          (product.format !== "video-invitation" ||
            item.videoId !== product.videoId)) ||
        (item.origin !== "video" && product.format !== "digital-e-invitation")
      )
        throw new BackendError(
          "This invitation is no longer available for purchase.",
          400,
          "INVALID_CART",
        );
      if (!previous) {
        if (state.n >= 5)
          throw new BackendError(
            "Your cart can hold up to five invitations.",
            400,
            "CART_FULL",
          );
      }
      const [frozen] = await freezeBasicDocuments(client, [item]);
      const snapshot: Record<string, unknown> = {
        ...item,
        ...(item.origin === "video" ? frozen : validatePersonalization(frozen)),
        updatedAt: Math.max(Date.now(), (previous?.updatedAt || 0) + 1),
      };
      delete snapshot.cartRevision;
      delete snapshot.languageDrafts;
      await client.query(
        `WITH saved AS (INSERT INTO cart_items(cart_id,item_id,product_id,snapshot,catalog_product_id,variant_id)
        VALUES($1,$2,$3,$4::jsonb,$5,$6) ON CONFLICT(cart_id,item_id) DO UPDATE SET
        product_id=excluded.product_id,snapshot=excluded.snapshot,catalog_product_id=excluded.catalog_product_id,
        variant_id=excluded.variant_id,updated_at=now())
        ${bumpRevision}`,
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
          (!i.document || typeof i.document !== "object")) ||
        (i.origin === "video" &&
          (!i.videoId ||
            !i.fields ||
            typeof i.fields !== "object" ||
            i.basic ||
            i.document)),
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
    if (
      items.some((item) => {
        const product = products.find((p) => p.id === item.design);
        return (
          !product ||
          (item.origin === "video"
            ? product.format !== "video-invitation" ||
              product.videoId !== item.videoId
            : product.format !== "digital-e-invitation")
        );
      })
    )
      throw new BackendError(
        "One of these invitations is no longer available.",
        400,
        "INVALID_CART",
      );
    if (
      items.some(
        (item) =>
          item.origin === "video" &&
          (item.language !== "en" ||
            (item.fontStyle || "template") !== "template"),
      )
    )
      throw new BackendError(
        "Final video delivery currently supports English with the template lettering.",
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
        ...(item.origin === "video" ? item : validatePersonalization(item)),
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
