import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
const origin = process.env.AUDIT_URL;
assert.equal(new URL(origin).hostname, "127.0.0.1");
const results = [];
await mkdir("performance-results", { recursive: true });
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
      { width: 320, height: 740 },
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      const context = await browser.newContext({
        viewport,
        reducedMotion: "no-preference",
      });
      const page = await context.newPage(),
        errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const fitted = () =>
        page.waitForFunction(() => {
          const stage = document.querySelector("#stage"),
            wrap = document.querySelector("#canvas-wrap"),
            card = wrap?.firstElementChild;
          if (!stage || !card) return false;
          const [width, height] = card.style.aspectRatio.split("/").map(Number);
          const compact =
            innerWidth <= 800 || (innerWidth <= 960 && innerHeight <= 500);
          const rect = card.getBoundingClientRect();
          const frame = stage.getBoundingClientRect();
          if (
            compact &&
            (rect.top < frame.top - 1 ||
              rect.bottom > frame.bottom + 1 ||
              rect.left < frame.left - 1 ||
              rect.right > frame.right + 1)
          )
            return false;
          const expected = Math.max(
            compact ? 0.01 : 0.2,
            Math.min(
              (stage.clientWidth - (compact ? 24 : 64)) / width,
              (stage.clientHeight - (compact ? 24 : 48)) / height,
              1.2,
            ),
          );
          return (
            Math.abs(card.getBoundingClientRect().width / width - expected) <
            0.000001
          );
        });
      try {
        await page.goto(origin + "/studio/?design=1&language=ta");
        await page.locator("[data-ready=true]").waitFor();
        await page.evaluate(() => document.fonts.ready);
        await fitted();
        for (const next of [
          { width: 1100, height: 720 },
          { width: 999, height: 760 },
          { width: 390, height: 844 },
          viewport,
        ]) {
          await page.setViewportSize(next);
          await fitted();
          await page.evaluate(
            () =>
              new Promise((r) =>
                requestAnimationFrame(() => requestAnimationFrame(r)),
              ),
          );
        }
        await page.locator("#zoom-in").click();
        const manual = await page
          .locator("#canvas-wrap .studio-card")
          .evaluate((e) => getComputedStyle(e).transform);
        await page.setViewportSize({ width: 1000, height: 800 });
        await page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => requestAnimationFrame(r)),
              ),
            ),
        );
        assert.equal(
          await page
            .locator("#canvas-wrap .studio-card")
            .evaluate((e) => getComputedStyle(e).transform),
          manual,
          "Resize must preserve manually selected zoom",
        );
        await page.locator("#zoom-fit").click();
        await fitted();
        await page.locator(".studio-brand").click();
        await page.waitForURL(origin + "/");
        await page.locator("[data-ready=true]").waitFor();
        assert.deepEqual(errors, []);
        results.push({
          browser: name,
          viewport,
          status: "PASS",
          checks: [
            "Startup with motion enabled",
            "Fitted resize across desktop/mobile breakpoints",
            "Manual zoom retained",
            "Fit restored",
            "Navigation cleanup",
            "No browser errors",
          ],
        });
      } catch (error) {
        results.push({
          browser: name,
          viewport,
          status: "FAIL",
          error: error.stack,
          errors,
        });
        throw error;
      } finally {
        await context.close();
        await writeFile(
          "performance-results/studio-resize.json",
          JSON.stringify(results, null, 2) + "\n",
        );
        console.log(JSON.stringify(results.at(-1)));
      }
    }
  } finally {
    await browser.close();
  }
}
