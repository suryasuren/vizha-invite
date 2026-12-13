import assert from "node:assert/strict";
import test from "node:test";
import { tsImport } from "tsx/esm/api";

const { measureDatabaseLatency, logDatabaseLatency } = await tsImport(
  "../../src/server/database-latency-probe.ts",
  import.meta.url,
);

function fakePool() {
  const pool = { queries: 0, released: 0, connects: 0 };
  pool.connect = async () => {
    pool.connects++;
    return {
      query: async (sql) => {
        assert.equal(sql, "SELECT 1");
        pool.queries++;
      },
      release: () => pool.released++,
    };
  };
  return pool;
}

test("latency probe times five queries on one connection and releases it", async () => {
  const pool = fakePool();
  const result = await measureDatabaseLatency(pool);
  assert.equal(result.queryMs.length, 5);
  assert.equal(pool.queries, 5);
  assert.equal(pool.released, 1);
  assert(Number.isFinite(result.connectMs) && Number.isFinite(result.medianMs));
  assert.deepEqual(Object.keys(result).sort(), [
    "connectMs",
    "medianMs",
    "minMs",
    "queryMs",
  ]);
});

test("latency probe runs only on Staging with the flag, at most once a minute", async () => {
  const env = { ...process.env };
  const logs = [];
  const original = console.log;
  console.log = (line) => logs.push(JSON.parse(line));
  try {
    const pool = fakePool();
    process.env.APP_ENV = "production";
    process.env.VIZHA_DB_LATENCY_PROBE = "true";
    logDatabaseLatency(pool, 10_000_000);
    process.env.APP_ENV = "staging";
    delete process.env.VIZHA_DB_LATENCY_PROBE;
    logDatabaseLatency(pool, 10_000_000);
    assert.equal(pool.connects, 0);
    process.env.VIZHA_DB_LATENCY_PROBE = "true";
    logDatabaseLatency(pool, 10_000_000);
    logDatabaseLatency(pool, 10_030_000);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(pool.connects, 1);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].event, "db_latency.probe");
    logDatabaseLatency(pool, 10_060_000);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(pool.connects, 2);
  } finally {
    console.log = original;
    process.env = env;
  }
});
