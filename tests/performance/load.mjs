import assert from "node:assert/strict";
import { generatedTestDatabase } from "../../scripts/backend/isolated-test-database.ts";
import { mkdir, writeFile } from "node:fs/promises";
import { backendConfig } from "../../src/server/environment.ts";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool.ts";
import { rateKey } from "../../src/server/auth/rate-limit.ts";

const origin = process.env.AUDIT_URL;
const config = backendConfig();
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
assert.equal(new URL(origin).hostname, "127.0.0.1");
assert(generatedTestDatabase(config.databaseURL, config.databaseId));
assert.equal(new URL(config.databaseURL).hostname, "127.0.0.1");
assert.equal(config.environment, "staging");
const soakSeconds = Number(process.env.VIZHA_LOAD_SOAK_SECONDS || 120);
assert(
  Number.isSafeInteger(soakSeconds) && soakSeconds >= 60 && soakSeconds <= 1800,
);
const cases = [
  ["/api/health/", [200]],
  ["/api/session/", [200]],
  ["/api/catalogue/", [200, 429]],
  ["/api/orders/", [401]],
];
const results = [];
const pool = createPool(config);
async function phase(name, concurrency, count, durationMs = 0) {
  const started = performance.now();
  let issued = 0;
  const latencies = [],
    statuses = {},
    failures = [];
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (
        durationMs ? performance.now() - started < durationMs : issued < count
      ) {
        const index = issued++;
        const [path, expected] = cases[index % cases.length];
        const at = performance.now();
        try {
          const response = await fetch(origin + path, {
            signal: AbortSignal.timeout(10000),
            redirect: "error",
          });
          statuses[response.status] = (statuses[response.status] || 0) + 1;
          assert(
            expected.includes(response.status),
            `Unexpected ${response.status} on ${path}`,
          );
          assert.match(response.headers.get("x-request-id"), /^[a-f0-9-]{36}$/);
          const body = await response.json();
          if (response.status === 429) {
            assert.equal(body.code, "RATE_LIMITED");
            assert(Number(response.headers.get("retry-after")) > 0);
          }
          if (path === "/api/health/") assert.equal(body.status, "ready");
          if (path === "/api/session/") assert.deepEqual(body, { user: null });
          latencies.push(performance.now() - at);
        } catch (error) {
          failures.push({
            path,
            error: error.name,
            message: error.message.slice(0, 160),
          });
        }
        if (durationMs)
          await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }),
  );
  latencies.sort((a, b) => a - b);
  const percentile = (p) =>
    Math.round(
      latencies[
        Math.min(latencies.length - 1, Math.floor(latencies.length * p))
      ] || 0,
    );
  const connections = (
    await pool.query(
      "SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname=current_database() AND application_name=$1",
      ["vizha-staging"],
    )
  ).rows[0].count;
  const result = {
    name,
    concurrency,
    requests: issued,
    elapsedMs: Math.round(performance.now() - started),
    statuses,
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    connections,
    failures,
    status:
      failures.length ||
      percentile(0.95) > 2500 ||
      connections > config.poolMax + 2
        ? "FAIL"
        : "PASS",
  };
  results.push(result);
  await writeFile(
    "performance-results/load.json",
    JSON.stringify(
      {
        status:
          results.length !== 6
            ? "INCOMPLETE"
            : results.every((row) => row.status === "PASS")
              ? "PASS"
              : "FAIL",
        scope:
          "isolated local production build; bounded closed-loop probes, not hosted capacity or availability certification",
        soakSeconds,
        results,
      },
      null,
      2,
    ),
  );
  console.log({
    phase: name,
    requests: issued,
    p95Ms: result.p95Ms,
    connections,
    status: result.status,
  });
}
await mkdir("performance-results", { recursive: true });
await writeFile(
  "performance-results/load.json",
  JSON.stringify({ status: "INCOMPLETE", results: [] }),
);
try {
  await assertDatabaseIdentity(pool, config);
  await phase("warmup", 1, 20);
  await phase("steady", 8, 160);
  await phase("stress", 32, 256);
  await phase("spike", 64, 256);
  await phase("recovery", 2, 40);
  await phase("short-soak", 4, 0, soakSeconds * 1000);
  assert.equal(results.length, 6);
  assert(
    results.every((row) => row.status === "PASS"),
    "Local load acceptance failed; inspect load.json",
  );
} finally {
  try {
    await assertDatabaseIdentity(pool, config);
    // Release only the local load fixture's anonymous catalogue bucket.
    await pool.query("DELETE FROM request_limits WHERE key=$1", [
      rateKey(config.secret, `${config.environment}:catalogue:read:127.0.0.1`),
    ]);
  } finally {
    await pool.end();
  }
}
