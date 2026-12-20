import { qualityHTTP2 } from "./quality-http2.mjs";
import nextEnv from "@next/env";
import { readFile, mkdir, open, rm, writeFile } from "node:fs/promises";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { withIsolatedTestDatabase } from "./isolated-test-database";
import { seedTestCatalogue } from "./seed-test-catalogue";

import {
  readPublishedTestCatalogue,
  seedPublishedTestCatalogue,
} from "./published-test-catalogue";

const suites: Record<string, string[]> = {
  http: ["tests/performance/http.mjs"],
  load: ["tests/performance/load.mjs"],
  "api-contracts": ["tests/migration/api-contracts.mjs"],
  "storefront-interactions": ["tests/migration/storefront-interactions.mjs"],
  "home-loading": ["tests/migration/home-loading.mjs"],
  "mobile-storefront": ["tests/migration/mobile-storefront.mjs"],
  seo: ["tests/migration/seo.mjs"],
  "catalogue-templates": ["tests/migration/catalogue-templates.mjs"],
  "photo-uploads": ["tests/migration/photo-uploads.mjs"],
  "http-recovery": ["tests/migration/http-recovery.mjs"],
  "http-deadlines": ["tests/migration/http-deadlines.mjs"],
  "download-network": ["tests/migration/download-network.mjs"],
  "delivery-download": ["tests/migration/delivery-download.mjs"],
  security: [
    "tests/migration/security.mjs",
    "tests/migration/browser-injection.mjs",
  ],
  audit: ["tests/performance/audit.mjs"],
  navigation: ["tests/migration/navigation.mjs"],
  account: ["tests/migration/account.mjs"],
  "studio-startup": [
    "tests/migration/studio-startup.mjs",
    "tests/migration/studio-render-parity.mjs",
    "tests/migration/studio-resize.mjs",
  ],
  "page-initialization": ["tests/migration/page-initialization.mjs"],
  "cart-navigation": ["tests/migration/cart-mobile-navigation.mjs"],
  notifications: ["tests/migration/notifications.mjs"],
  payments: [
    "tests/migration/payments.mjs",
    "tests/migration/payment-reviews.mjs",
  ],
  cart: ["tests/migration/cart.mjs"],
  personalization: ["tests/migration/personalization.mjs"],
  "session-sync": ["tests/migration/session-sync.mjs"],
  "delivery-worker": ["tests/migration/delivery-worker.mjs"],
  "content-security": ["tests/migration/content-security.mjs"],
  motion: ["tests/migration/motion.mjs"],
  regression: ["tests/performance/regression.mjs"],
  responsive: ["tests/performance/responsive.mjs"],
  loading: ["tests/performance/loading.mjs"],
  "loading-states": ["tests/migration/loading-states.mjs"],
  "deferred-artwork": ["tests/migration/deferred-artwork.mjs"],
  lighthouse: [
    "tests/performance/lighthouse.mjs",
    "tests/performance/budgets.mjs",
  ],
};
const selected = process.argv.slice(2);
if (!selected.length) selected.push(...Object.keys(suites));
const availableSuites = {
  ...suites,
  "published-performance": ["tests/performance/published.mjs"],
  capacity: ["tests/performance/capacity.mjs"],
};
const capacityDurations: Record<string, number> = {
  smoke: 60,
  target: 60,
  sustained: 1800,
  spike: 540,
  soak: 28800,
};
const capacityProfile = process.env.VIZHA_CAPACITY_PROFILE || "smoke";
if (
  selected.includes("capacity") &&
  !Object.hasOwn(capacityDurations, capacityProfile)
)
  throw Error("Unknown capacity profile.");
if (selected.some((name) => !Object.hasOwn(availableSuites, name)))
  throw Error("Unknown quality suite.");
const port = await new Promise<number>((resolve, reject) => {
  const socket = createServer();
  socket.once("error", reject);
  socket.listen(0, "127.0.0.1", () => {
    const address = socket.address();
    if (!address || typeof address === "string")
      return reject(Error("No test port available."));
    socket.close((error) => (error ? reject(error) : resolve(address.port)));
  });
});
const transport =
  process.env.QUALITY_HTTP2 === "true" ? await qualityHTTP2(port) : null;
const origin = transport?.origin || `http://127.0.0.1:${port}`;
if (transport) process.env.VIZHA_TEST_TLS_SPKI = transport.spki;
nextEnv.loadEnvConfig(process.cwd(), true);
if (process.env.APP_ENV && process.env.APP_ENV !== "staging")
  throw Error("Quality tests are local Staging only.");
const published = selected.includes("published-performance")
  ? await readPublishedTestCatalogue()
  : null;
await withIsolatedTestDatabase(async (env) => {
  Object.assign(process.env, env);
  Object.assign(process.env, {
    APP_ENV: "staging",
    VIZHA_BACKEND_TEST: "true",
    VIZHA_QUALITY_TEST: "true",
    VIZHA_QUALITY_RUN_ID: randomUUID(),
    STAGING_APP_ORIGIN: origin,
    STAGING_RESEND_API_KEY: "",
    STAGING_EMAIL_ALLOWLIST: "",
    STAGING_ADMIN_EMAILS: `payments-${randomUUID()}@example.invalid`,
    VIZHA_OPERATIONS_ENABLED: "false",
    VIZHA_OPERATIONS_ALERTS_ENABLED: "false",
    STAGING_DELIVERY_ARCHIVE_ENABLED: "false",
    RAZORPAY_MODE: "test",
    RAZORPAY_KEY_ID: "rzp_test_qualityfixture",
    RAZORPAY_KEY_SECRET: "quality-fixture-no-provider-access",
    RAZORPAY_WEBHOOK_SECRET: "quality-fixture-webhook-no-provider-access",
    RAZORPAY_WEBHOOK_SECRET_PREVIOUS: "",
    PAYMENT_DATA_KEY: randomBytes(32).toString("hex"),
    PAYMENT_STORE: "local",
    AUDIT_URL: origin,
    VIZHA_QUALITY_HTTP_ORIGIN: `http://127.0.0.1:${port}`,
  });
  await seedTestCatalogue();
  if (published) await seedPublishedTestCatalogue(published);
  const children = new Set<ChildProcess>();
  const previousTypes = await readFile("next-env.d.ts", "utf8");
  const results: { suite: string; status: string; exitCode: number }[] = [];
  function launch(
    args: string[],
    stdio: "inherit" | ["ignore", number, number] = "inherit",
  ) {
    const child = spawn(process.execPath, args, {
      env: process.env,
      stdio,
      detached: true,
    });
    children.add(child);
    child.once("exit", () => children.delete(child));
    return child;
  }
  function stop(child: ChildProcess, signal: NodeJS.Signals = "SIGTERM") {
    if (child.pid) {
      try {
        process.kill(-child.pid, signal);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
      }
    }
  }
  async function run(script: string[], timeoutMs = 600000) {
    const child = launch(script);
    return new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => stop(child, "SIGKILL"), timeoutMs);
      child.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.once("exit", (code, signal) => {
        if (code !== 0)
          console.error("Quality command failed", {
            script: script.at(-1),
            code,
            signal,
          });
        clearTimeout(timer);
        resolve(code ?? 1);
      });
    });
  }
  let interrupted = false;
  const interrupt = () => {
    interrupted = true;
    for (const child of children) stop(child);
  };
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  await mkdir("performance-results/quality", { recursive: true });
  await writeFile("performance-results/quality/suites.json", "[]\n");
  await rm("performance-results/quality/fixture-cleanup.json", { force: true });
  const log = await open("performance-results/quality/server.log", "w");
  try {
    if (await run(["node_modules/next/dist/bin/next", "build"]))
      throw Error("Quality build failed.");
    const server = launch(
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      ["ignore", log.fd, log.fd],
    );
    let ready = false;
    for (let attempt = 0; attempt < 60 && !interrupted; attempt++) {
      if (server.exitCode !== null || server.signalCode)
        throw Error("Quality server exited before readiness.");
      try {
        const response = await fetch(`http://127.0.0.1:${port}/api/health/`, {
          signal: AbortSignal.timeout(1000),
        });
        if (response.ok) {
          ready = true;
          break;
        }
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!ready) throw Error("Quality server did not become ready.");
    process.env.VIZHA_QUALITY_SERVER_PID = String(server.pid);
    for (const suite of selected) {
      if (interrupted) break;
      let code = 0;
      for (const script of availableSuites[
        suite as keyof typeof availableSuites
      ]) {
        code = await run(
          ["--import", "tsx", script],
          suite === "capacity"
            ? (capacityDurations[capacityProfile] + 600) * 1000
            : 600000,
        );
        if (code || interrupted) break;
      }
      results.push({ suite, status: code ? "FAIL" : "PASS", exitCode: code });
      await writeFile(
        "performance-results/quality/suites.json",
        JSON.stringify(results, null, 2),
      );
    }
    if (
      interrupted ||
      results.length !== selected.length ||
      results.some((row) => row.status !== "PASS")
    )
      process.exitCode = 1;
  } finally {
    for (const child of children) stop(child);
    const deadline = Date.now() + 5000;
    while (children.size && Date.now() < deadline)
      await new Promise((resolve) => setTimeout(resolve, 50));
    for (const child of children) stop(child, "SIGKILL");
    const generatedTypes = await readFile("next-env.d.ts", "utf8");
    if (generatedTypes.includes(".next-quality-test/"))
      await writeFile("next-env.d.ts", previousTypes);
    await log.close();
    process.removeListener("SIGINT", interrupt);
    process.removeListener("SIGTERM", interrupt);
  }
}, "quality").finally(async () => {
  await transport?.close();
});
