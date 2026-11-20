import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { allPassed } from "./checks.mjs";
import { watchBrowserErrors } from "../helpers/browser-errors.mjs";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5175",
  results = [];
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Use a local server.");
const routes = [
  "/",
  "/e-invitations/",
  "/login/",
  "/account/",
  "/studio/?design=1&language=ta",
  "/help/",
  "/about/",
  "/printing/",
  "/privacy/",
  "/shipping/",
  "/refunds/",
  "/terms/",
];
await mkdir("performance-results", { recursive: true });
for (const [name, engine] of [
  ["chromium", chromium],
  ["firefox", firefox],
  ["webkit", webkit],
]) {
  let browser;
  try {
    browser = await engine.launch(
      name === "chromium" ? { channel: "chrome" } : {},
    );
  } catch (e) {
    results.push({ browser: name, status: "BLOCKED", reason: e.message });
    continue;
  }
  try {
    const sizes =
      name === "chromium"
        ? [
            [320, 740],
            [430, 932],
            [844, 390],
            [768, 1024],
            [1024, 768],
            [1920, 1080],
            [2560, 1080],
          ]
        : [
            [1440, 900],
            [390, 844],
          ];
    for (const [width, height] of sizes) {
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: "reduce",
        deviceScaleFactor: width === 430 ? 2 : 1,
      });
      await context.addInitScript(() =>
        sessionStorage.setItem("vizha-nav-location-asked", "1"),
      );
      for (const route of routes) {
        const page = await context.newPage();
        const errors = [];
        const flushErrors = watchBrowserErrors(page, base, errors);
        let row = {
          browser: name,
          version: browser.version(),
          route,
          width,
          height,
          dpr: width === 430 ? 2 : 1,
        };
        try {
          await page.goto(base + route);
          if (route === "/printing/") {
            await page.waitForURL("**/shipping/");
            await page.waitForLoadState("load");
          }
          await page.locator('[data-ready="true"]').waitFor();
          if (route.startsWith("/studio"))
            await page.waitForFunction(
              () =>
                document
                  .querySelector("#workspace")
                  ?.getAttribute("aria-busy") === "false",
            );
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(100);
          row.layout = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth,
            brokenImages: [...document.images]
              .filter((i) => i.complete && !i.naturalWidth && !i.hidden)
              .map((i) => i.getAttribute("src")),
          }));
          await flushErrors();
          row.errors = [...errors];
          row.status =
            row.layout.scrollWidth > width ||
            row.errors.length ||
            row.layout.brokenImages.length
              ? "FAIL"
              : "PASS";
        } catch (e) {
          await flushErrors();
          row.status = "FAIL";
          row.error = e.message;
          row.errors = [...errors];
        }
        results.push(row);
        await writeFile(
          "performance-results/responsive.json",
          JSON.stringify(results, null, 2),
        );
        await page.close();
      }
      console.log(name, width, height, "done");
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
await writeFile(
  "performance-results/responsive.json",
  JSON.stringify(results, null, 2),
);
if (!allPassed(results)) process.exitCode = 1;
