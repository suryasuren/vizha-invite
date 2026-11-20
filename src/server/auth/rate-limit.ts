import { createHmac } from "node:crypto";
import type { Pool } from "pg";

export function rateKey(secret: string, key: string) {
  return createHmac("sha256", secret).update(key).digest("hex");
}
export async function consumeRate(
  pool: Pool,
  key: string,
  windowSeconds: number,
  max: number,
) {
  const { rows } = await pool.query(
    `INSERT INTO request_limits (key, count, expires_at) VALUES ($1, 1, now() + $2 * interval '1 second')
    ON CONFLICT (key) DO UPDATE SET
    count = CASE WHEN request_limits.expires_at <= now() THEN 1 ELSE request_limits.count + 1 END,
    expires_at = CASE WHEN request_limits.expires_at <= now() THEN now() + $2 * interval '1 second' ELSE request_limits.expires_at END
    RETURNING count, greatest(1, ceil(extract(epoch from (expires_at - clock_timestamp()))))::integer AS retry_after`,
    [key, windowSeconds],
  );
  return {
    allowed: rows[0].count <= max,
    retryAfter: rows[0].count <= max ? null : (rows[0].retry_after as number),
  };
}
