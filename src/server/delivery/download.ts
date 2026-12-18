import { itemFullyRefunded } from "./jobs";
import type { Pool } from "pg";
import { BackendError } from "../environment";
import { deliveryItemId } from "./archive-config.js";

export async function requirePurchasedInvitation(
  pool: Pool,
  userId: string,
  itemId: string,
) {
  if (!deliveryItemId(itemId))
    throw new BackendError(
      "Invitation download is unavailable.",
      404,
      "NOT_FOUND",
    );
  const { rows } = await pool.query(
    `SELECT i.id FROM order_items i JOIN orders o ON o.id=i.order_id
     WHERE i.id=$1 AND o.user_id=$2 AND o.status='paid' AND o.mode='live' AND NOT ${itemFullyRefunded}`,
    [itemId, userId],
  );
  if (!rows.length)
    throw new BackendError(
      "Invitation download is unavailable.",
      404,
      "NOT_FOUND",
    );
}
