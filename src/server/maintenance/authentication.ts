import type { Pool, PoolClient } from "pg";

export async function authenticationLifetimeStatus(db: Pool | PoolClient) {
  const { rows } = await db.query<{
    observed_at: Date;
    active_sessions: number;
    expired_sessions: number;
    excessive_sessions: number;
    active_otps: number;
    expired_otps: number;
    excessive_otps: number;
    oldest_expired_session_seconds: number;
    oldest_expired_otp_seconds: number;
  }>(`
    WITH observed AS (SELECT statement_timestamp() AS at),
    sessions AS (
      SELECT count(*) FILTER (WHERE "expiresAt">at)::integer AS active_sessions,
        count(*) FILTER (WHERE "expiresAt"<=at)::integer AS expired_sessions,
        count(*) FILTER (WHERE "expiresAt">least(at,"updatedAt")+interval '7 days 1 minute')::integer AS excessive_sessions,
        coalesce(greatest(0,extract(epoch FROM at-min("expiresAt"))),0)::double precision AS oldest_expired_session_seconds
      FROM auth_sessions CROSS JOIN observed GROUP BY at
    ), otps AS (
      SELECT count(*) FILTER (WHERE "expiresAt">at)::integer AS active_otps,
        count(*) FILTER (WHERE "expiresAt"<=at)::integer AS expired_otps,
        count(*) FILTER (WHERE "expiresAt">least(at,"createdAt")+interval '6 minutes')::integer AS excessive_otps,
        coalesce(greatest(0,extract(epoch FROM at-min("expiresAt"))),0)::double precision AS oldest_expired_otp_seconds
      FROM auth_verifications CROSS JOIN observed
      WHERE identifier LIKE 'sign-in-otp-%' GROUP BY at
    )
    SELECT at AS observed_at,
      coalesce(active_sessions,0) AS active_sessions,
      coalesce(expired_sessions,0) AS expired_sessions,
      coalesce(excessive_sessions,0) AS excessive_sessions,
      coalesce(active_otps,0) AS active_otps,
      coalesce(expired_otps,0) AS expired_otps,
      coalesce(excessive_otps,0) AS excessive_otps,
      coalesce(oldest_expired_session_seconds,0) AS oldest_expired_session_seconds,
      coalesce(oldest_expired_otp_seconds,0) AS oldest_expired_otp_seconds
    FROM observed LEFT JOIN sessions ON true LEFT JOIN otps ON true
  `);
  const row = rows[0];
  return {
    status: row.excessive_sessions || row.excessive_otps ? "FAIL" : "PASS",
    observedAt: row.observed_at.toISOString(),
    sessions: {
      active: row.active_sessions,
      expired: row.expired_sessions,
      beyondMaximumLifetime: row.excessive_sessions,
      oldestExpiredSeconds: row.oldest_expired_session_seconds,
    },
    signInOtps: {
      active: row.active_otps,
      expired: row.expired_otps,
      beyondMaximumLifetime: row.excessive_otps,
      oldestExpiredSeconds: row.oldest_expired_otp_seconds,
    },
  };
}
