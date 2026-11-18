import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { backendConfig } from "../../src/server/environment";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import { cleanupExpiredRecords } from "../../src/server/maintenance/cleanup";

test("expired-record cleanup is bounded, concurrent and safe during renewal", async () => {
  const config = backendConfig();
  assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
  assert.equal(new URL(config.databaseURL).pathname, "/vizha_staging_test");
  const pool = createPool(config),
    id = randomUUID();
  let lock;
  try {
    await assertDatabaseIdentity(pool, config);
    // Remove only expired fixture records left by previous isolated test runs.
    await cleanupExpiredRecords(pool, 10000);
    await pool.query(
      'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [id, "Cleanup fixture", `${id}@example.com`],
    );
    await pool.query(
      `INSERT INTO auth_sessions(id,"userId",token,"expiresAt","updatedAt") VALUES
      ($1,$3,$1,now()-interval '1 day',now()),($2,$3,$2,now()+interval '1 day',now())`,
      [`${id}-expired`, `${id}-valid`, id],
    );
    await pool.query(
      `INSERT INTO auth_verifications(id,identifier,value,"expiresAt") VALUES
      ($1,$3,'fixture',now()-interval '1 day'),($2,$3,'fixture',now()+interval '1 day')`,
      [`${id}-expired`, `${id}-valid`, id],
    );
    await pool.query(
      `INSERT INTO request_limits(key,count,expires_at)
      SELECT $1 || '-' || n,1,now()-interval '1 day' FROM generate_series(1,25) n`,
      [id],
    );
    await pool.query(
      "INSERT INTO request_limits(key,count,expires_at) VALUES($1,2,now()+interval '1 day')",
      [`${id}-valid`],
    );
    for (const batch of [0, -1, 10001, 1.5])
      await assert.rejects(cleanupExpiredRecords(pool, batch));

    lock = await pool.connect();
    await lock.query("BEGIN");
    await lock.query("SELECT key FROM request_limits WHERE key=$1 FOR UPDATE", [
      `${id}-1`,
    ]);
    const results = await Promise.all([
      cleanupExpiredRecords(pool, 5),
      cleanupExpiredRecords(pool, 5),
    ]);
    assert.equal(
      results.reduce((sum, r) => sum + r.request_limits, 0),
      10,
    );
    assert(results.every((r) => Object.values(r).every((count) => count <= 5)));
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::integer AS count FROM request_limits WHERE key LIKE $1",
          [`${id}-%`],
        )
      ).rows[0].count,
      16,
    );
    await lock.query(
      "UPDATE request_limits SET count=3,expires_at=now()+interval '1 day' WHERE key=$1",
      [`${id}-1`],
    );
    await lock.query("COMMIT");
    lock.release();
    lock = undefined;

    const final = await cleanupExpiredRecords(pool, 1000);
    assert.equal(final.request_limits, 14);
    assert.equal((await cleanupExpiredRecords(pool, 1000)).request_limits, 0);
    const remaining = await pool.query(
      "SELECT key,count FROM request_limits WHERE key LIKE $1 ORDER BY key",
      [`${id}-%`],
    );
    assert.deepEqual(remaining.rows, [
      { key: `${id}-1`, count: 3 },
      { key: `${id}-valid`, count: 2 },
    ]);
    for (const table of ["auth_sessions", "auth_verifications"])
      assert.deepEqual(
        (
          await pool.query(`SELECT id FROM ${table} WHERE id LIKE $1`, [
            `${id}-%`,
          ])
        ).rows,
        [{ id: `${id}-valid` }],
      );
  } finally {
    if (lock) {
      await lock.query("ROLLBACK");
      lock.release();
    }
    await pool.query("DELETE FROM request_limits WHERE key LIKE $1", [
      `${id}-%`,
    ]);
    await pool.query("DELETE FROM auth_verifications WHERE identifier=$1", [
      id,
    ]);
    await pool.query("DELETE FROM users WHERE id=$1", [id]);
    await pool.end();
  }
});
