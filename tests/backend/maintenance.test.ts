import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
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
  assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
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

test("authentication monitoring detects excessive lifetimes without exposing or changing credentials", async () => {
  const { authenticationLifetimeStatus } =
    await import("../../src/server/maintenance/authentication");
  const config = backendConfig();
  assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
  assert.equal(new URL(config.databaseURL).pathname, "/" + testDatabaseName());
  const pool = createPool(config);
  const client = await pool.connect();
  const id = randomUUID();
  try {
    await client.query("BEGIN");
    const baseline = await authenticationLifetimeStatus(client);
    await client.query(
      'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [id, "Lifetime fixture", `${id}@example.invalid`],
    );
    await client.query(
      `INSERT INTO auth_sessions(id,"userId",token,"expiresAt","updatedAt") VALUES
      ($1,$4,$1,now()+interval '8 days',now()),
      ($2,$4,$2,now()+interval '7 days',now()),
      ($3,$4,$3,now()-interval '2 days',now())`,
      [`${id}-long`, `${id}-valid`, `${id}-expired`, id],
    );
    await client.query(
      `INSERT INTO auth_verifications(id,identifier,value,"expiresAt") VALUES
      ($1,$4,$1,now()+interval '10 minutes'),
      ($2,$4,$2,now()+interval '5 minutes'),
      ($3,$4,$3,now()-interval '2 days')`,
      [
        `${id}-long`,
        `${id}-valid`,
        `${id}-expired`,
        `sign-in-otp-${id}@example.invalid`,
      ],
    );
    const result = await authenticationLifetimeStatus(client);
    assert.equal(result.status, "FAIL");
    assert.equal(
      result.sessions.beyondMaximumLifetime,
      baseline.sessions.beyondMaximumLifetime + 1,
    );
    assert.equal(
      result.signInOtps.beyondMaximumLifetime,
      baseline.signInOtps.beyondMaximumLifetime + 1,
    );
    assert.equal(result.sessions.active, baseline.sessions.active + 2);
    assert.equal(result.signInOtps.active, baseline.signInOtps.active + 2);
    assert(result.sessions.oldestExpiredSeconds >= 2 * 86400);
    assert(result.signInOtps.oldestExpiredSeconds >= 2 * 86400);
    assert(!JSON.stringify(result).includes(id));
    await client.query(
      "UPDATE auth_sessions SET \"expiresAt\"=now()+interval '7 days' WHERE id=$1",
      [`${id}-long`],
    );
    await client.query(
      "UPDATE auth_verifications SET \"expiresAt\"=now()+interval '5 minutes' WHERE id=$1",
      [`${id}-long`],
    );
    const recovered = await authenticationLifetimeStatus(client);
    assert.equal(recovered.status, baseline.status);
    assert.equal(
      (
        await client.query(
          'SELECT count(*)::integer AS n FROM auth_sessions WHERE "userId"=$1',
          [id],
        )
      ).rows[0].n,
      3,
    );
    assert.equal(
      (
        await client.query(
          "SELECT count(*)::integer AS n FROM auth_verifications WHERE identifier=$1",
          [`sign-in-otp-${id}@example.invalid`],
        )
      ).rows[0].n,
      3,
    );
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});

test("expiry monitoring detects excessive original lifetimes even after time has passed", async () => {
  const { authenticationLifetimeStatus } =
    await import("../../src/server/maintenance/authentication");
  const config = backendConfig();
  assert(process.env.VIZHA_BACKEND_TEST === "true" && config.local);
  const pool = createPool(config),
    client = await pool.connect(),
    id = randomUUID();
  try {
    await client.query("BEGIN");
    const before = await authenticationLifetimeStatus(client);
    await client.query(
      'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
      [id, "Elapsed lifetime fixture", `${id}@example.invalid`],
    );
    await client.query(
      `INSERT INTO auth_sessions(id,"userId",token,"expiresAt","updatedAt") VALUES($1,$1,$1,now()+interval '2 days',now()-interval '6 days')`,
      [id],
    );
    await client.query(
      `INSERT INTO auth_verifications(id,identifier,value,"expiresAt","createdAt") VALUES($1,$2,$1,now()+interval '5 minutes',now()-interval '5 minutes')`,
      [id, `sign-in-otp-${id}@example.invalid`],
    );
    const result = await authenticationLifetimeStatus(client);
    assert.equal(
      result.sessions.beyondMaximumLifetime,
      before.sessions.beyondMaximumLifetime + 1,
    );
    assert.equal(
      result.signInOtps.beyondMaximumLifetime,
      before.signInOtps.beyondMaximumLifetime + 1,
    );
    assert.equal(result.status, "FAIL");
    assert(!JSON.stringify(result).includes(id));
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await pool.end();
  }
});
