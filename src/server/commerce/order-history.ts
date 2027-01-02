// Shared by the two history views only. Archive markers never affect payment
// reconciliation, invoice access, fulfillment or a later order by the same user.
export const visibleInOrderHistory = `NOT EXISTS (
  SELECT 1 FROM object_store a
  WHERE a.store='order-history-archive' AND a.key=o.id::text
)`;
