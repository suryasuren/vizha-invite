import type { Pool } from "pg";

const targets = [
  ["auth_verifications", "expiresAt", "id"],
  ["auth_sessions", "expiresAt", "id"],
  ["request_limits", "expires_at", "key"],
] as const;

export async function cleanupExpiredRecords(pool: Pool, batchSize = 1000) {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 10000)
    throw Error("Cleanup batch must be between 1 and 10000.");
  const counts: Record<string, number> = {};
  for (const [table, expiry, id] of targets) {
    // Identifiers are fixed above. Concurrent cleanup/renewal skips locked rows;
    // each statement commits independently so a failed later table can retry.
    const result = await pool.query(
      `WITH expired AS (
         SELECT "${id}" FROM "${table}" WHERE "${expiry}" < now()
         ORDER BY "${expiry}","${id}" FOR UPDATE SKIP LOCKED LIMIT $1
       ) DELETE FROM "${table}" WHERE "${id}" IN (SELECT "${id}" FROM expired)`,
      [batchSize],
    );
    counts[table] = result.rowCount ?? 0;
  }
  return counts;
}
