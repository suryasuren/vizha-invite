import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";
import { mkdir, writeFile } from "node:fs/promises";
import { lighthouseRoutes, lighthouseProfiles } from "./checks.mjs";
const phase = process.env.AUDIT_PHASE || "optimized",
  base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Use a local server.");
const dir = `performance-results/${phase}/lighthouse`;
// With QUALITY_HTTP2, Chrome reaches the TLS transport (pinned test key) and
// Node metadata requests use the plain-HTTP backend behind it.
const metadataBase = process.env.VIZHA_QUALITY_HTTP_ORIGIN || base;
await mkdir(dir, { recursive: true });
const summary = [];
const sampleId = new Date().toISOString().replaceAll(":", "-");
const staging = process.env.APP_ENV === "staging";
const robots = staging
  ? await fetch(new URL("/robots.txt", metadataBase)).then((r) => r.text())
  : "";
await writeFile(`${dir}/summary.json`, "[]\n");
const profiles = process.env.AUDIT_PROFILES?.split(",") || lighthouseProfiles;
if (!profiles.length || profiles.some((p) => !lighthouseProfiles.includes(p)))
  throw Error("Unknown Lighthouse profile.");
for (const formFactor of profiles)
  for (const route of lighthouseRoutes) {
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
      chromePath: process.env.CHROME_PATH,
    });
    try {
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
        // Staging must stay unindexed. Check that policy separately; retain every
        // other SEO audit. These scores do not certify production crawlability.
        skipAudits: staging ? ["is-crawlable"] : [],
        formFactor,
        throttling:
          formFactor === "desktop"
            ? {
                rttMs: 40,
                throughputKbps: 10240,
                cpuSlowdownMultiplier: 1,
                requestLatencyMs: 0,
                downloadThroughputKbps: 0,
                uploadThroughputKbps: 0,
              }
            : undefined,
        screenEmulation:
          formFactor === "desktop"
            ? {
                mobile: false,
                width: 1440,
                height: 900,
                deviceScaleFactor: 1,
                disabled: false,
              }
            : undefined,
      });
      const name =
        (route.split("?")[0].replaceAll("/", "_") || "home") + "-" + formFactor;
      await writeFile(`${dir}/${name}.json`, report);
      const headers = staging
        ? (await fetch(metadataBase + route, { method: "HEAD" })).headers
        : null;
      summary.push({
        route,
        formFactor,
        version: lhr.lighthouseVersion,
        transport: base.startsWith("https:") ? "http2" : "http1.1",
        environment: staging ? "staging" : "production",
        seoScope: staging
          ? "technical SEO; staging intentionally noindex"
          : "production",
        indexingPolicyValid: staging
          ? /\bnoindex\b/i.test(headers.get("x-robots-tag") || "") &&
            /^Disallow:\s*\/\s*$/im.test(robots)
          : undefined,
        config: lhr.configSettings,
        score: lhr.categories.performance.score,
        scores: Object.fromEntries(
          Object.entries(lhr.categories).map(([key, value]) => [
            key,
            value.score,
          ]),
        ),
        contentValid:
          lhr.audits["http-status-code"]?.score === 1 &&
          lhr.audits["errors-in-console"]?.score === 1 &&
          !lhr.audits["network-requests"]?.details?.items?.some(
            (item) =>
              item.statusCode >= 400 &&
              !(
                item.statusCode === 401 &&
                new URL(item.url).pathname === "/api/cart/"
              ),
          ),
        metrics: Object.fromEntries(
          [
            "first-contentful-paint",
            "largest-contentful-paint",
            "cumulative-layout-shift",
            "total-blocking-time",
            "speed-index",
            "server-response-time",
          ].map((id) => [id, lhr.audits[id]?.numericValue]),
        ),
        diagnostics: Object.entries(lhr.audits)
          .filter(([id, a]) => a.score !== null && a.score < 0.9)
          .map(([id, a]) => ({ id, title: a.title, value: a.displayValue })),
        runtimeError: lhr.runtimeError,
      });
      await writeFile(`${dir}/summary.json`, JSON.stringify(summary, null, 2));
      // Keep each complete or interrupted sample when the same isolated build
      // is measured repeatedly; the stable summary still feeds the CI gate.
      await writeFile(
        `${dir}/sample-${sampleId}.json`,
        JSON.stringify(summary, null, 2),
      );
      console.log(phase, formFactor, route, summary.at(-1).score);
    } finally {
      await chrome.kill();
    }
  }
