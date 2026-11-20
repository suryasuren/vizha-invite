import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { transaction } from "../../src/server/database/pool";

/** Only generated rate-limit rows are touched; no account or provider writes. */
export async function rehearseTransactionRecovery(
  pool: Pool,
  expectedDatabaseId: string,
) {
  const identity = await pool.query(
    "SELECT environment,instance_id,current_user AS role FROM deployment_identity WHERE singleton=true",
  );
  assert.equal(identity.rows[0]?.environment, "staging");
  assert.equal(identity.rows[0]?.instance_id, expectedDatabaseId);
  assert.equal(identity.rows[0]?.role, "vizha_staging_app");
  const prefix = `acceptance-transaction-${randomUUID()}`;
  const keys = ["timeout", "constraint", "disconnect"].map(
    (suffix) => `${prefix}-${suffix}`,
  );
  const checks: string[] = [];
  const insert =
    "INSERT INTO request_limits(key,count,expires_at) VALUES($1,1,now()+interval '1 minute')";
  try {
    await assert.rejects(
      transaction(pool, async (client) => {
        await client.query("SET LOCAL statement_timeout='100ms'");
        await client.query(insert, [keys[0]]);
        await client.query("SELECT pg_sleep(1)");
      }),
      { code: "57014" },
    );
    checks.push("Statement timeout rejects the transaction");
    await assert.rejects(
      transaction(pool, async (client) => {
        await client.query(insert, [keys[1]]);
        await client.query(insert, [keys[1]]);
      }),
      { code: "23505" },
    );
    checks.push("Constraint violation rejects the transaction");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(insert, [keys[2]]);
    } finally {
      // Close only this rehearsal's client, never terminate a shared backend.
      client.release(true);
    }
    for (const key of keys) {
      assert.equal(
        (await pool.query("SELECT key FROM request_limits WHERE key=$1", [key]))
          .rowCount,
        0,
      );
      await transaction(pool, async (recovered) => {
        await recovered.query("SET LOCAL lock_timeout='5s'");
        await recovered.query(insert, [key]);
      });
      assert.equal(
        (await pool.query("SELECT key FROM request_limits WHERE key=$1", [key]))
          .rowCount,
        1,
      );
    }
    checks.push("All three failed writes roll back without partial effects");
    checks.push("Fresh transactions commit each same key after recovery");
  } finally {
    await pool.query("DELETE FROM request_limits WHERE key=ANY($1::text[])", [
      keys,
    ]);
  }
  assert.equal(
    (
      await pool.query(
        "SELECT key FROM request_limits WHERE key=ANY($1::text[])",
        [keys],
      )
    ).rowCount,
    0,
  );
  return {
    status: "PASS",
    checks,
    cleanupVerified: true,
    scope:
      "Real staging transaction timeout, constraint rollback, connection closure and recovery using the application role. No provider writes; lost provider acknowledgements are covered separately.",
  };
}
