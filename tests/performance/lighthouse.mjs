import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";
import { mkdir, writeFile } from "node:fs/promises";
const phase = process.env.AUDIT_PHASE || "optimized",
  base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Use a local server.");
const dir = `performance-results/${phase}/lighthouse`;
await mkdir(dir, { recursive: true });
const summary = [];
for (const formFactor of (process.env.AUDIT_PROFILES || "mobile,desktop").split(
  ",",
))
  for (const route of [
    "/",
    "/e-invitations.html",
    "/studio/?design=1101&language=ta",
  ]) {
    const chrome = await launch({
      chromeFlags: ["--headless=new", "--no-first-run"],
      chromePath: process.env.CHROME_PATH,
    });
    try {
      const { lhr, report } = await lighthouse(base + route, {
        port: chrome.port,
        output: "json",
        logLevel: "error",
        onlyCategories: ["performance"],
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
      summary.push({
        route,
        formFactor,
        version: lhr.lighthouseVersion,
        config: lhr.configSettings,
        score: lhr.categories.performance.score,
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
      console.log(phase, formFactor, route, summary.at(-1).score);
    } finally {
      await chrome.kill();
    }
  }
