import { testDatabaseName } from "../../scripts/testing/isolated-test-database";
import { localPostgresHost } from "../../scripts/testing/local-test-environment";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { publicCatalogue } from "../../src/server/commerce/catalogue";
import { purchaseHistory } from "../../src/server/commerce/orders";
import { getCart } from "../../src/server/commerce/cart";

if (
  process.env.VIZHA_BACKEND_TEST !== "true" ||
  new URL(process.env.STAGING_DATABASE_URL!).hostname !== "127.0.0.1" ||
  new URL(process.env.STAGING_DATABASE_URL!).pathname !==
    "/" + testDatabaseName()
)
  throw Error("Fault injection requires the isolated local test database.");

test("connection loss rolls back incomplete writes and the application pool recovers", async () => {
  const pool = createPool(backendConfig());
  const admin = new pg.Pool({
    host: localPostgresHost(),
    port: 55432,
    user: "vizha_local_admin",
    database: testDatabaseName(),
    max: 1,
  });
  const key = `failure-${randomUUID()}`;
  const client = await pool.connect();
  client.on("error", () => {});
  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO request_limits(key,count,expires_at) VALUES($1,1,now()+interval '1 minute')",
      [key],
    );
    const pid = (await client.query("SELECT pg_backend_pid() AS pid")).rows[0]
      .pid;
    const terminated = await admin.query(
      "SELECT pg_terminate_backend(pid) AS terminated FROM pg_stat_activity WHERE pid=$1 AND datname=$2 AND application_name='vizha-staging'",
      [pid, testDatabaseName()],
    );
    assert.equal(terminated.rows[0]?.terminated, true);
    await assert.rejects(client.query("COMMIT"));
  } finally {
    client.release(true);
    try {
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS count FROM request_limits WHERE key=$1",
            [key],
          )
        ).rows[0].count,
        0,
      );
    } finally {
      await pool.end();
      await admin.end();
    }
  }
});

test("hostile SQL-looking values remain bound data and cannot change ownership or catalogue tables", async () => {
  const pool = createPool(backendConfig());
  try {
    for (const value of [
      "' OR 1=1 --",
      "'; DROP TABLE users; --",
      "\\'; SELECT pg_sleep(60); --",
      "' UNION SELECT secret FROM auth_sessions --",
    ]) {
      assert.deepEqual((await publicCatalogue(pool, 1, value)).products, []);
      assert.deepEqual((await purchaseHistory(pool, value)).orders, []);
      assert.deepEqual((await getCart(pool, value)).items, []);
    }
    assert.equal(
      (await pool.query("SELECT to_regclass('public.users')::text AS name"))
        .rows[0].name,
      "users",
    );
  } finally {
    await pool.end();
  }
});

test("staging recovery rehearsal proves timeout, constraint and disconnected-client rollback", async () => {
  const { rehearseTransactionRecovery } =
    await import("../../scripts/testing/transaction-rehearsal");
  const config = backendConfig();
  const pool = createPool(config);
  try {
    const result = await rehearseTransactionRecovery(pool, config.databaseId);
    assert.equal(result.status, "PASS");
    assert.equal(result.cleanupVerified, true);
  } finally {
    await pool.end();
  }
});
