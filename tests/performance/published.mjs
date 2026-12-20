import lighthouse from "lighthouse";
import { publicRoutes } from "../../src/lib/search-policy.js";
import { launch } from "chrome-launcher";
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { authenticateTestContext, seedTestCart } from "../helpers/test-auth.ts";
const base = process.env.AUDIT_URL;
if (
  !base ||
  new URL(base).hostname !== "127.0.0.1" ||
  process.env.VIZHA_QUALITY_TEST !== "true"
)
  throw Error("Isolated quality harness required");
const out =
  process.env.QUALITY_HTTP2 === "true"
    ? "performance-results/published-http2"
    : "performance-results/published";
await mkdir(out, { recursive: true });
const results = [];
const routes = process.env.PERFORMANCE_ROUTES?.split(",") || [
  "/",
  "/e-invitations/",
  "/studio/?design=7",
  "/studio/?design=1",
  "/cart/",
  "/account/",
  "/login/",
  "/help/",
  "/about/",
  "/shipping/",
  "/refunds/",
  "/privacy/",
  "/terms/",
];
for (const formFactor of ["mobile", "desktop"])
  for (const route of routes) {
    const chrome = await launch({
      chromeFlags: [
        "--headless=new",
        "--no-first-run",
        ...(process.env.VIZHA_TEST_TLS_SPKI
          ? [
              "--ignore-certificate-errors-spki-list=" +
                process.env.VIZHA_TEST_TLS_SPKI,
            ]
          : []),
      ],
    });
    let connection;
    try {
      const authenticated = route === "/account/" || route === "/cart/";
      if (authenticated) {
        connection = await chromium.connectOverCDP(
          `http://127.0.0.1:${chrome.port}`,
        );
        const ctx = connection.contexts()[0];
        await authenticateTestContext(ctx, base);
        if (route === "/cart/") await seedTestCart(ctx, base);
      }
      const { lhr, report } = await lighthouse(base + route, {
        port: chrome.port,
        output: "json",
        logLevel: "error",
        onlyCategories: [
          "performance",
          "accessibility",
          "best-practices",
          "seo",
        ],
        skipAudits: publicRoutes.includes(new URL(route, base).pathname)
          ? []
          : ["is-crawlable"],
        formFactor,
        disableStorageReset: authenticated,
        ...(formFactor === "desktop"
          ? {
              screenEmulation: {
                mobile: false,
                width: 1440,
                height: 900,
                deviceScaleFactor: 1,
                disabled: false,
              },
              throttling: {
                rttMs: 40,
                throughputKbps: 10240,
                cpuSlowdownMultiplier: 1,
                requestLatencyMs: 0,
                downloadThroughputKbps: 0,
                uploadThroughputKbps: 0,
              },
            }
          : {}),
      });
      connection ||= await chromium.connectOverCDP(
        `http://127.0.0.1:${chrome.port}`,
      );
      const audited = await connection.contexts()[0].newPage();
      await audited.setViewportSize(
        formFactor === "mobile"
          ? { width: 390, height: 844 }
          : { width: 1440, height: 900 },
      );
      await audited.goto(base + route, { waitUntil: "networkidle" });
      await audited
        .locator("[data-ready=true]")
        .first()
        .waitFor({ timeout: 20000 });
      const validContent =
        audited &&
        (route.startsWith("/studio/")
          ? (await audited.locator("#canvas-wrap .studio-card").count()) === 1
          : (await audited.locator("main").count()) > 0);
      const name = route.replace(/[^a-zA-Z0-9]/g, "_") + "-" + formFactor;
      await writeFile(`${out}/${name}.json`, report);
      const row = {
        route,
        formFactor,
        validContent,
        scores: Object.fromEntries(
          Object.entries(lhr.categories).map(([k, v]) => [
            k,
            Math.round(v.score * 100),
          ]),
        ),
        metrics: Object.fromEntries(
          [
            "first-contentful-paint",
            "largest-contentful-paint",
            "cumulative-layout-shift",
            "total-blocking-time",
            "speed-index",
          ].map((k) => [k, lhr.audits[k].numericValue]),
        ),
        errors: lhr.audits["errors-in-console"].details?.items || [],
        runtimeError: lhr.runtimeError,
        transport:
          process.env.QUALITY_HTTP2 === "true"
            ? "Loopback HTTPS/HTTP2 gateway; temporary test certificate"
            : "Loopback HTTP/1.1 Next server",
        scope:
          "Optimized build; public Staging catalogue copied into an isolated test DB; mobile simulated slow 4G/4x CPU; desktop 10Mbps/40ms; technical SEO excludes intentional Staging noindex",
      };
      results.push(row);
      await writeFile(`${out}/summary.json`, JSON.stringify(results, null, 2));
      console.log(JSON.stringify(row));
    } finally {
      await chrome.kill();
    }
  }
if (
  results.some(
    (r) =>
      Object.values(r.scores).some((s) => s < 95) ||
      r.metrics["largest-contentful-paint"] > 4000 ||
      r.runtimeError ||
      r.errors.length ||
      !r.validContent,
  )
)
  process.exitCode = 1;
