import assert from "node:assert/strict";
import { mkdir, writeFile, rename } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { backendConfig } from "../../src/server/environment.ts";
import {
  createPool,
  assertDatabaseIdentity,
} from "../../src/server/database/pool.ts";
import { authenticateTestContext, seedTestCart } from "../helpers/test-auth.ts";
import { testDatabaseName } from "../../scripts/backend/isolated-test-database.ts";

const origin = process.env.AUDIT_URL;
assert.equal(new URL(origin).hostname, "127.0.0.1");
assert.equal(new URL(origin).protocol, "http:");
testDatabaseName();
const profiles = {
  smoke: [{ name: "smoke", users: 5, seconds: 60 }],
  // A bounded test of the directive's target concurrency, not a substitute for
  // the sustained/spike/soak profiles or distributed hosted acceptance.
  target: [{ name: "target", users: 1000, seconds: 60 }],
  sustained: [{ name: "sustained", users: 100, seconds: 1800 }],
  spike: [
    { name: "baseline", users: 100, seconds: 120 },
    { name: "spike", users: 500, seconds: 300 },
    { name: "recovery", users: 100, seconds: 120 },
  ],
  soak: [{ name: "soak", users: 100, seconds: 28800 }],
};
const profile = process.env.VIZHA_CAPACITY_PROFILE || "smoke";
assert(Object.hasOwn(profiles, profile), "Unknown capacity profile");
const phases = profiles[profile];
const controller = new AbortController();
const stop = () => controller.abort();
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
const report = {
  status: "INCOMPLETE",
  profile,
  scope:
    "Synthetic local application capacity only; not hosted capacity, availability, login throughput or provider acceptance. Shared-IP catalogue throttling remains enforced.",
  targets: {
    readP95Ms: 300,
    writeP95Ms: 500,
    p99Ms: 1000,
    maximum5xxRate: 0.001,
  },
  phases: [],
};
const output = `performance-results/capacity-${profile}.json`;
await mkdir("performance-results", { recursive: true });
async function save() {
  await writeFile(output + ".tmp", JSON.stringify(report, null, 2) + "\n");
  await rename(output + ".tmp", output);
}
await save();
// One-millisecond buckets up to the request deadline keep eight-hour memory bounded.
function histogram() {
  return new Uint32Array(10002);
}
function percentile(values, fraction) {
  const count = values.reduce((a, b) => a + b, 0);
  if (!count) return null;
  const target = Math.ceil(count * fraction);
  let cumulative = 0;
  for (let i = 0; i < values.length; i++) {
    cumulative += values[i];
    if (cumulative >= target) return i;
  }
  return null;
}
const config = backendConfig();
const monitor = createPool(config, false, 1);
const serverPID = Number(process.env.VIZHA_QUALITY_SERVER_PID);
assert(Number.isSafeInteger(serverPID) && serverPID > 0);
const inspectProcess = promisify(execFile);
async function sampleResources() {
  const { stdout } = await inspectProcess(
    "ps",
    ["-o", "ppid=,rss=", "-p", String(serverPID)],
    { timeout: 5000 },
  );
  const [parent, rssKiB] = stdout.trim().split(/\s+/).map(Number);
  assert.equal(
    parent,
    process.ppid,
    "The capacity probe must observe its runner's owned server.",
  );
  assert(Number.isFinite(rssKiB) && rssKiB > 0);
  const { rows } = await monitor.query(
    "SELECT count(*)::int AS connections FROM pg_stat_activity WHERE datname=current_database() AND application_name=$1",
    ["vizha-staging"],
  );
  return {
    at: new Date().toISOString(),
    rssKiB,
    connections: rows[0].connections,
  };
}
report.resourceLimits = {
  serverRSSMiB: 512,
  applicationConnections: config.poolMax,
  monitoringConnections: 1,
};
const users = [];
let browser;
try {
  await assertDatabaseIdentity(monitor, config);
  browser = await chromium.launch({ channel: "chrome" });
  for (let i = 0; i < Math.max(...phases.map((p) => p.users)); i++) {
    controller.signal.throwIfAborted();
    const context = await browser.newContext();
    try {
      await authenticateTestContext(context, origin);
      const item = await seedTestCart(context, origin);
      const cookies = await context.cookies(origin);
      const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
      assert(cookie.includes("session_token="));
      users.push({ cookie, item });
    } finally {
      await context.close();
    }
  }
  await browser.close();
  browser = null;
  // No rate-limit clearing after fixture setup or during the measured workload.
  for (const phase of phases) {
    const started = performance.now();
    const reads = histogram(),
      writes = histogram();
    const result = {
      ...phase,
      status: "INCOMPLETE",
      requests: 0,
      successful: 0,
      unexpected: 0,
      serverErrors: 0,
      throttled: 0,
      transportErrors: 0,
      elapsedSeconds: 0,
      readP50Ms: null,
      readP95Ms: null,
      readP99Ms: null,
      writeP50Ms: null,
      writeP95Ms: null,
      writeP99Ms: null,
      statuses: {},
      failures: [],
      slowSamples: [],
      resources: [await sampleResources()],
    };
    report.phases.push(result);
    await save();
    let checkpoint = started;
    let saving = Promise.resolve();
    function snapshot() {
      result.elapsedSeconds = Math.round((performance.now() - started) / 1000);
      result.readP50Ms = percentile(reads, 0.5);
      result.readP95Ms = percentile(reads, 0.95);
      result.readP99Ms = percentile(reads, 0.99);
      result.writeP50Ms = percentile(writes, 0.5);
      result.writeP95Ms = percentile(writes, 0.95);
      result.writeP99Ms = percentile(writes, 0.99);
      saving = saving.then(async () => {
        result.resources.push(await sampleResources());
        await save();
      });
      // Attach rejection immediately while requests continue until this phase ends.
      void saving.catch(() => {});
    }
    await Promise.all(
      users.slice(0, phase.users).map(async (user, index) => {
        let step = index;
        let random = (0x6d2b79f5 ^ index) >>> 0;
        function nextRandom() {
          random ^= random << 13;
          random ^= random >>> 17;
          random ^= random << 5;
          return (random >>> 0) / 4294967296;
        }
        await delay(Math.floor(nextRandom() * 2000), undefined, {
          signal: controller.signal,
        });
        while (
          performance.now() - started < phase.seconds * 1000 &&
          !controller.signal.aborted
        ) {
          const operation = step++ % 20;
          const write = operation === 4 || operation === 14;
          const path = write
            ? `/api/cart/items/${user.item.id}/`
            : operation === 0
              ? "/api/storefront/catalogue/?summary=true"
              : operation % 3 === 0
                ? "/api/orders/"
                : operation % 3 === 1
                  ? "/api/cart/"
                  : "/api/session/";
          const at = performance.now();
          const startedAt = new Date().toISOString();
          result.requests++;
          try {
            const response = await fetch(origin + path, {
              method: write ? "PUT" : "GET",
              redirect: "error",
              signal: AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(10000),
              ]),
              headers: {
                Cookie: user.cookie,
                Origin: origin,
                "Content-Type": "application/json",
              },
              ...(write
                ? {
                    body: JSON.stringify({
                      item: { ...user.item, updatedAt: Date.now() },
                      expectedUpdatedAt: user.item.updatedAt,
                    }),
                  }
                : {}),
            });
            const headersMs = Math.ceil(performance.now() - at);
            result.statuses[response.status] =
              (result.statuses[response.status] || 0) + 1;
            if (response.status >= 500) result.serverErrors++;
            if (response.status === 429) result.throttled++;
            const body = await response.json();
            const bodyMs = Math.ceil(performance.now() - at) - headersMs;
            assert.equal(
              response.status,
              200,
              `Unexpected HTTP ${response.status}`,
            );
            assert.match(
              response.headers.get("x-request-id"),
              /^[a-f0-9-]{36}$/,
            );
            if (write) {
              const item = body.items?.find((item) => item.id === user.item.id);
              assert(item && Number.isSafeInteger(item.updatedAt));
              user.item = item;
            } else if (path === "/api/session/") assert(body.user);
            else if (path === "/api/cart/")
              assert(body.items?.some((item) => item.id === user.item.id));
            else if (path === "/api/orders/")
              assert(Array.isArray(body.orders));
            else
              assert(Array.isArray(body.products) && body.products.length > 0);
            result.successful++;
            const latency = Math.min(10001, Math.ceil(performance.now() - at));
            (write ? writes : reads)[latency]++;
            if (latency > (write ? 500 : 300) && result.slowSamples.length < 20)
              result.slowSamples.push({
                operation: write ? "cart-write" : path,
                durationMs: latency,
                startedAt,
                headersMs,
                bodyMs,
                phaseElapsedSeconds: Math.round((at - started) / 1000),
                requestId: response.headers.get("x-request-id"),
              });
          } catch (error) {
            if (controller.signal.aborted) break;
            result.unexpected++;
            if (error.name === "TypeError" || error.name === "TimeoutError")
              result.transportErrors++;
            if (result.failures.length < 20)
              result.failures.push({
                operation: write ? "cart-write" : path,
                error: error.name,
                message: String(error.message).slice(0, 120),
              });
          }
          if (performance.now() - checkpoint >= 60000) {
            checkpoint = performance.now();
            snapshot();
            console.log(
              JSON.stringify({
                phase: phase.name,
                seconds: result.elapsedSeconds,
                requests: result.requests,
                unexpected: result.unexpected,
              }),
            );
          }
          await delay(2000 + Math.floor(nextRandom() * 3000), undefined, {
            signal: controller.signal,
          });
        }
      }),
    );
    snapshot();
    await saving;
    result.status =
      !controller.signal.aborted &&
      result.elapsedSeconds >= phase.seconds &&
      result.requests > 0 &&
      result.unexpected === 0 &&
      result.readP95Ms !== null &&
      result.writeP95Ms !== null &&
      result.readP99Ms !== null &&
      result.writeP99Ms !== null &&
      result.readP95Ms <= 300 &&
      result.writeP95Ms <= 500 &&
      result.readP99Ms <= 1000 &&
      result.writeP99Ms <= 1000 &&
      result.serverErrors / result.requests <= 0.001 &&
      result.resources.every(
        (sample) =>
          sample.rssKiB <= 512 * 1024 &&
          sample.connections <= config.poolMax + 1,
      )
        ? "PASS"
        : "FAIL";
    await save();
  }
  report.status =
    report.phases.length === phases.length &&
    report.phases.every((p) => p.status === "PASS")
      ? "PASS"
      : "FAIL";
  if (report.status !== "PASS") process.exitCode = 1;
} catch (error) {
  report.status = controller.signal.aborted ? "INTERRUPTED" : "FAIL";
  report.error = {
    name: error.name,
    message: String(error.message).slice(0, 160),
  };
  process.exitCode = 1;
} finally {
  await browser?.close();
  await monitor.end();
  await save();
  process.removeListener("SIGINT", stop);
  process.removeListener("SIGTERM", stop);
}
