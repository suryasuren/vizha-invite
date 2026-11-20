import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
const base = process.env.AUDIT_URL;
assert(base && ["127.0.0.1", "localhost"].includes(new URL(base).hostname));
const browser = await chromium.launch({ channel: "chrome" });
const rows = [];
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.loadingShifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          if (!entry.hadRecentInput)
            window.loadingShifts.push({
              score: entry.value,
              time: entry.startTime,
              sources: entry.sources.map((source) => ({
                target: source.node?.id || source.node?.className,
                previous: source.previousRect.toJSON(),
                current: source.currentRect.toJSON(),
              })),
            });
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto(`${base}/studio/?design=1&language=ta`);
    await page.locator('[data-ready="true"]').waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    });
    const shifts = await page.evaluate(() => window.loadingShifts);
    const cls = shifts.reduce((sum, shift) => sum + shift.score, 0);
    rows.push({ width, cls, shifts, status: cls <= 0.1 ? "PASS" : "FAIL" });
    await context.close();
  }
} finally {
  await browser.close();
}
await mkdir("performance-results", { recursive: true });
await writeFile(
  "performance-results/loading.json",
  JSON.stringify(rows, null, 2),
);
console.log(rows.map(({ width, cls, status }) => ({ width, cls, status })));
assert(
  rows.every((row) => row.status === "PASS"),
  "Initial Studio layout shift exceeds 0.1",
);
