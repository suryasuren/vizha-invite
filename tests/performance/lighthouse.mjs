import lighthouse from "lighthouse";
import { privatePrefixes, publicRoutes } from "../../src/lib/search-policy.js";
import { localSearchRequest } from "../helpers/local-search.mjs";
import { launch } from "chrome-launcher";
import { mkdir, writeFile } from "node:fs/promises";
import { lighthouseRoutes, lighthouseProfiles } from "./checks.mjs";
const phase = process.env.AUDIT_PHASE || "optimized",
  base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Use a local server.");
const dir = `performance-results/${phase}/lighthouse`;
const metadataBase = process.env.VIZHA_QUALITY_HTTP_ORIGIN || base;
await mkdir(dir, { recursive: true });
const summary = [];
const sampleId = new Date().toISOString().replaceAll(":", "-");
const staging = process.env.APP_ENV === "staging";
const probe = (path) =>
  localSearchRequest(metadataBase, new URL(base).host, path);
const robots = staging ? (await probe("/robots.txt")).body : "";
await writeFile(`${dir}/summary.json`, "[]\n");
const profiles = process.env.AUDIT_PROFILES?.split(",") || lighthouseProfiles;
if (!profiles.length || profiles.some((p) => !lighthouseProfiles.includes(p)))
  throw Error("Unknown Lighthouse profile.");
for (const formFactor of profiles)
  for (const route of lighthouseRoutes) {
    const isPublic = publicRoutes.includes(new URL(route, base).pathname);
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
      const directive = staging
        ? (await probe(route)).headers["x-robots-tag"]
        : null;
      summary.push({
        route,
        formFactor,
        version: lhr.lighthouseVersion,
        transport: base.startsWith("https:") ? "http2" : "http1.1",
        environment: staging ? "staging" : "production",
        seoScope: isPublic
          ? "public including crawlability"
          : "private, intentionally noindex",
        indexingPolicyValid: staging
          ? /^Allow: \/$/m.test(robots) &&
            !/^Disallow: \/$/m.test(robots) &&
            privatePrefixes.every((prefix) =>
              robots.includes(`Disallow: ${prefix}`),
            ) &&
            (isPublic
              ? directive === "index, follow" &&
                lhr.audits["is-crawlable"]?.score === 1
              : /\bnoindex\b/i.test(directive || ""))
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
      await writeFile(
        `${dir}/sample-${sampleId}.json`,
        JSON.stringify(summary, null, 2),
      );
      console.log(phase, formFactor, route, summary.at(-1).score);
    } finally {
      await chrome.kill();
    }
  }
