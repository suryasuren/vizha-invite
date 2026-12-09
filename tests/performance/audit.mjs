import { authenticateTestContext, seedTestCart } from "../helpers/test-auth.ts";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { verifyStudioTargetAlternatives } from "../helpers/studio-accessibility.mjs";
import { allPassed } from "./checks.mjs";
import { cssEquivalence } from "../helpers/css-equivalence.mjs";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const phase = process.env.AUDIT_PHASE || "optimized",
  base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname))
  throw Error("Use a local isolated test server.");
const out = `performance-results/${phase}`;
await mkdir(out, { recursive: true });
const compareCSS = await cssEquivalence(process.env.VIZHA_CSS_BASELINE, out);
const cataloguePath = process.env.CATALOGUE_PATH || "/e-invitations/";
const routes = [
  "/",
  cataloguePath,
  "/login/",
  "/account/",
  "/studio/?design=1&language=ta",
  "/help/",
  "/about/",
  "/cart/",
  "/privacy/",
  "/shipping/",
  "/refunds/",
  "/terms/",
];
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--disable-gpu"],
});
const report = {
  phase,
  base,
  browser: browser.version(),
  startedAt: new Date().toISOString(),
  configuration:
    "Production static build, loopback, unthrottled, cold browser context per route, DPR 1; lab data only.",
  pages: [],
};
try {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ])
    for (const route of routes) {
      const context = await browser.newContext({
        viewport,
        reducedMotion: "reduce",
        isMobile: viewport.width < 500,
        hasTouch: viewport.width < 500,
      });
      if (route === "/account/" || route === "/cart/") {
        await authenticateTestContext(context, base);
        if (route === "/cart/") await seedTestCart(context, base);
      }
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      const errors = [],
        networkFailures = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (r) => {
        const expectedGuest =
          r.status() === 401 && new URL(r.url()).pathname === "/api/cart/";
        if (r.status() >= 400 && !expectedGuest)
          networkFailures.push({ url: r.url(), status: r.status() });
      });
      await page.addInitScript(() => {
        sessionStorage.setItem("vizha-nav-location-asked", "1");
        window.audit = {
          lcp: null,
          cls: 0,
          longTasks: [],
          events: [],
          shifts: [],
        };
        for (const type of [
          "largest-contentful-paint",
          "layout-shift",
          "longtask",
          "event",
        ])
          try {
            new PerformanceObserver((list) => {
              for (const e of list.getEntries()) {
                if (type === "largest-contentful-paint")
                  audit.lcp = e.startTime;
                if (type === "layout-shift" && !e.hadRecentInput) {
                  audit.cls += e.value;
                  audit.shifts.push({ time: e.startTime, value: e.value });
                }
                if (type === "longtask")
                  audit.longTasks.push({
                    start: e.startTime,
                    duration: e.duration,
                  });
                if (type === "event" && e.interactionId)
                  audit.events.push({
                    name: e.name,
                    duration: e.duration,
                    inputDelay: e.processingStart - e.startTime,
                    processing: e.processingEnd - e.processingStart,
                    presentation: e.startTime + e.duration - e.processingEnd,
                  });
              }
            }).observe({ type, buffered: true, durationThreshold: 16 });
          } catch {}
      });
      const capturePath = route === cataloguePath ? "/e-invitations" : route;
      const slug =
        (capturePath.split("?")[0].replaceAll("/", "_").replace(".html", "") ||
          "home") +
        "-" +
        viewport.width;
      const row = {
        route,
        viewport,
        slug,
        errors,
        networkFailures,
        checks: [],
        screenshots: [],
      };
      async function shot(state) {
        await page.evaluate(async () => {
          for (const img of document.images) img.loading = "eager";
          await Promise.allSettled(
            [...document.images].map((img) => img.decode()),
          );
          await document.fonts.ready;
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          );
        });
        await page.waitForTimeout(100);
        if (compareCSS)
          row.checks.push(await compareCSS(page, `${slug}-${state}`));
        await page.screenshot({
          path: `${out}/${slug}-${state}.png`,
          fullPage: true,
          animations: "disabled",
        });
        row.screenshots.push(`${slug}-${state}.png`);
      }
      async function measure(name, action) {
        const start = performance.now();
        await action();
        await page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            ),
        );
        row.checks.push({
          name,
          actionToTwoFramesMs: performance.now() - start,
          status: "PASS",
        });
      }
      try {
        const response = await page.goto(base + route);
        row.httpStatus = response.status();
        await page.locator('[data-ready="true"]').waitFor();
        await page.evaluate(() => document.fonts.ready);
        if (route.startsWith("/studio"))
          await page.waitForFunction(
            () =>
              document
                .querySelector("#workspace")
                ?.getAttribute("aria-busy") === "false",
          );
        row.startup = await page.evaluate(() => ({
          fcp: performance.getEntriesByName("first-contentful-paint")[0]
            ?.startTime,
          ttfb: performance.getEntriesByType("navigation")[0].responseStart,
          domNodes: document.querySelectorAll("*").length,
          transferBytes: performance
            .getEntriesByType("resource")
            .reduce((n, e) => n + e.transferSize, 0),
          ...audit,
        }));
        await shot("initial");
        row.controls = await page
          .locator(
            'a,button,input,select,textarea,summary,[role="tab"],[role="button"]',
          )
          .evaluateAll((els) =>
            els.map((e, i) => ({
              index: i,
              tag: e.tagName,
              id: e.id,
              role: e.getAttribute("role"),
              type: e.getAttribute("type"),
              name:
                e.getAttribute("aria-label") ||
                e.textContent.trim().replace(/\s+/g, " ").slice(0, 90),
              href: e.getAttribute("href"),
              data: { ...e.dataset },
              visible: !!e.getClientRects().length,
            })),
          );
        row.layout = await page.evaluate(() => ({
          width: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          height: document.documentElement.scrollHeight,
          landmarks: [
            ...document.querySelectorAll("header,main,footer,h1,dialog"),
          ].map((e) => ({
            tag: e.tagName,
            id: e.id,
            x: e.getBoundingClientRect().x,
            y: e.getBoundingClientRect().y,
            w: e.getBoundingClientRect().width,
            h: e.getBoundingClientRect().height,
          })),
        }));
        await page.evaluate(
          await readFile(require.resolve("axe-core/axe.min.js"), "utf8"),
        );
        row.accessibility = await page.evaluate(async () => {
          const r = await axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          });
          return r.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            description: v.description,
            nodes: v.nodes.map((n) => ({
              target: n.target,
              summary: n.failureSummary,
              checks: n.any.map((check) => check.data),
            })),
          }));
        });
        row.rawAccessibility = row.accessibility;
        if (route.startsWith("/studio")) {
          const reviewed = await verifyStudioTargetAlternatives(
            page,
            row.accessibility,
          );
          row.accessibility = reviewed.remaining;
          row.accessibilityExceptions = reviewed.exceptions;
        }
        if (route === "/" || route === cataloguePath) {
          await measure("search open", () => page.keyboard.press("Control+k"));
          await page.locator("#invitation-search").fill("wedding");
          await page.waitForTimeout(200);
          await shot("search");
          await page.keyboard.press("Escape");
          await measure("preview open", () =>
            page
              .locator(route === "/" ? "[data-rail-open]" : "[data-preview]")
              .first()
              .click(),
          );
          await page.evaluate(() => document.fonts.ready);
          await shot("preview");
          await measure("preview language", () =>
            page.locator('[data-preview-language="ta"]').click(),
          );
          await measure("preview close", () => page.keyboard.press("Escape"));
          if (route === cataloguePath) {
            await measure("occasion tab", () =>
              page.locator('[data-filter="engagement"]').click(),
            );
            await shot("filtered");
          }
        } else if (route === "/account/") {
          assert.equal(new URL(page.url()).pathname, "/account/");
          row.checks.push({
            name: "Authenticated account rendered",
            status: "PASS",
          });
        } else if (route === "/login/") {
          await page.locator("#email").fill("invalid-email");
          await measure("invalid email feedback", () =>
            page.locator('#auth-form [type="submit"]').click(),
          );
          assert.equal(
            await page.locator("#email").getAttribute("aria-invalid"),
            "true",
          );
          assert.equal(await page.locator("#login-error").isVisible(), true);
          assert.match(
            await page.locator("#email").getAttribute("aria-describedby"),
            /\blogin-error\b/,
          );
          await shot("invalid-email");
        } else if (route.startsWith("/studio")) {
          await measure("studio preview open", () =>
            page.locator("#preview-button").click(),
          );
          await shot("preview");
          await measure("studio preview close", () =>
            page.locator("#close-preview").click(),
          );
        }
        // Measure frame intervals during a finite native wheel-scroll window, not average FPS.
        await page.evaluate(() => {
          window.auditFrames = [];
          window.frameStop = false;
          let previous;
          function tick(t) {
            if (previous) auditFrames.push(t - previous);
            previous = t;
            if (!frameStop) requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        });
        for (let i = 0; i < 8; i++) {
          await page.mouse.wheel(0, 250);
          await page.waitForTimeout(50);
        }
        await page.waitForTimeout(100);
        row.scroll = await page.evaluate(() => {
          frameStop = true;
          const a = auditFrames.slice().sort((a, b) => a - b),
            q = (p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
          return {
            samples: a.length,
            p50: q(0.5),
            p75: q(0.75),
            p90: q(0.9),
            p95: q(0.95),
            max: a.at(-1),
            over20ms: a.filter((x) => x > 20).length,
          };
        });
        const session = await context.newCDPSession(page);
        await session.send("Performance.enable");
        row.runtime = (
          await session.send("Performance.getMetrics")
        ).metrics.filter((m) =>
          [
            "JSHeapUsedSize",
            "Nodes",
            "LayoutCount",
            "RecalcStyleCount",
            "TaskDuration",
          ].includes(m.name),
        );
        row.final = await page.evaluate(() => audit);
        row.status =
          row.checks.some((check) => check.status === "FAIL") ||
          errors.length ||
          networkFailures.length ||
          row.accessibility.length ||
          row.layout.scrollWidth > viewport.width
            ? "FAIL"
            : "PASS";
      } catch (e) {
        row.status = "FAIL";
        row.failure = e.stack;
      }
      report.pages.push(row);
      console.log(
        phase,
        viewport.width,
        route,
        row.status,
        row.startup?.lcp,
        row.failure?.split("\n")[0] || "",
      );
      await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
      await context.close();
    }
} finally {
  await browser.close();
  await compareCSS?.finish(
    report.pages.length === routes.length * 2 && allPassed(report.pages),
  );
}
console.log("Report: " + out + "/report.json");

if (!allPassed(report.pages)) process.exitCode = 1;
