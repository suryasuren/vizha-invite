import assert from "node:assert/strict";
import { allPassed } from "./checks.mjs";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Use a local fixture server.");
const results = [];
await mkdir("performance-results", { recursive: true });
async function test(name, fn, info = {}) {
  try {
    const actual = await fn();
    results.push({ name, ...info, status: "PASS", actual });
    console.log("PASS", name);
  } catch (e) {
    results.push({ name, ...info, status: "FAIL", error: e.stack });
    console.log("FAIL", name, e.message.slice(0, 180));
  }
  await writeFile(
    "performance-results/regression.json",
    JSON.stringify(results, null, 2),
  );
}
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
    results.push({
      name: name + " availability",
      status: "BLOCKED",
      error: e.message,
    });
    continue;
  }
  const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage();
  page.setDefaultTimeout(10000);
  const visit = async (route) => {
    await page.goto(base + route);
    await page.locator('[data-ready="true"]').waitFor();
  };
  const info = {
    browser: name,
    version: browser.version(),
    viewport: "1440x900",
  };
  await context.addInitScript(() =>
    sessionStorage.setItem("vizha-nav-location-asked", "1"),
  );
  try {
    await test(
      name + " catalogue tabs, refresh, history state",
      async () => {
        await visit("/e-invitations/");
        await page.locator(".ec-card").first().waitFor();
        await page.locator('[data-filter="engagement"]').click();
        await page.waitForTimeout(200);
        const count = await page.locator(".ec-card").count();
        assert.equal(count, 0);
        assert.equal(
          await page.locator("#product-grid .empty-state").isVisible(),
          true,
        );
        await page.reload();
        await page.locator('[data-ready="true"]').waitFor();
        assert.equal(
          await page
            .locator('[data-filter="engagement"]')
            .getAttribute("aria-selected"),
          "true",
        );
        assert.equal(await page.locator(".ec-card").count(), count);
        await visit("/help/");
        await page.goBack();
        await page.locator('[data-ready="true"]').waitFor();
        assert.equal(
          await page
            .locator('[data-filter="engagement"]')
            .getAttribute("aria-selected"),
          "true",
        );
        await page.goForward();
        assert.equal(new URL(page.url()).pathname, "/help/");
        return { count };
      },
      info,
    );
    await test(
      name + " dropdown Escape preserves dialog and focus",
      async () => {
        await visit("/");
        await page.locator('footer [data-info="language"]').click();
        await page.locator("#content-dialog .vz-pick-button").first().click();
        assert(await page.locator(".vz-pick.is-open").count());
        await page.keyboard.press("Escape");
        assert(await page.locator("#content-dialog").evaluate((e) => e.open));
        assert.equal(await page.locator(".vz-pick.is-open").count(), 0);
        await page.keyboard.press("Escape");
        assert.equal(
          await page.locator("#content-dialog").evaluate((e) => e.open),
          false,
        );
        return "Nested Escape and dialog dismissal passed";
      },
      info,
    );
    await test(
      name + " stable card nodes after repeated language updates",
      async () => {
        await visit("/e-invitations/");
        await page.locator(".ec-card").first().waitFor();
        return await page.evaluate(() => {
          const node = document.querySelector(".ec-card");
          for (let i = 0; i < 20; i++)
            dispatchEvent(new CustomEvent("invitation-language-change"));
          if (document.querySelector(".ec-card") !== node)
            throw Error("Card DOM replaced");
          return { updates: 20, retained: true };
        });
      },
      info,
    );
    await test(
      name + " studio edit, drag, autosave, undo and preview",
      async () => {
        await visit("/studio/?design=1&language=ta");
        await page.waitForFunction(
          () =>
            document.querySelector("#workspace").getAttribute("aria-busy") ===
            "false",
        );
        const layer = page
          .locator("#canvas-wrap [data-layer]")
          .filter({ has: page.locator(".studio-text-content") })
          .first();
        await layer.click({ force: true });
        const id = await layer.getAttribute("data-layer");
        const initial = await page.evaluate(
          (id) =>
            JSON.parse(
              localStorage.getItem("vizha-studio-v1:1:ta"),
            ).layers.find((l) => l.id === id),
          id,
        );
        const box = await layer.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(
          box.x + box.width / 2 + 35,
          box.y + box.height / 2 + 25,
          { steps: 12 },
        );
        await page.mouse.up();
        await page.waitForTimeout(400);
        const final = await page.evaluate(
          (id) =>
            JSON.parse(
              localStorage.getItem("vizha-studio-v1:1:ta"),
            ).layers.find((l) => l.id === id),
          id,
        );
        assert(final.x !== initial.x || final.y !== initial.y);
        await page.locator("#undo").click();
        await page.waitForTimeout(350);
        const undo = await page.evaluate(
          (id) =>
            JSON.parse(
              localStorage.getItem("vizha-studio-v1:1:ta"),
            ).layers.find((l) => l.id === id),
          id,
        );
        assert.equal(undo.x, initial.x);
        assert.equal(undo.y, initial.y);
        await page.locator("#preview-button").click();
        assert(await page.locator("#studio-preview").evaluate((e) => e.open));
        await page.keyboard.press("Escape");
        return {
          initial: { x: initial.x, y: initial.y },
          final: { x: final.x, y: final.y },
        };
      },
      info,
    );
    if (name === "chromium") {
      await test(
        "100 search modal cycles: retained DOM and heap",
        async () => {
          await visit("/e-invitations/");
          const cdp = await context.newCDPSession(page);
          await cdp.send("HeapProfiler.collectGarbage");
          const before = await cdp.send("Memory.getDOMCounters");
          const heapBefore = await cdp.send("Runtime.getHeapUsage");
          for (let i = 0; i < 100; i++) {
            await page.keyboard.press("Control+k");
            await page.locator("#invitation-search").fill("wedding");
            await page.waitForTimeout(20);
            await page.keyboard.press("Escape");
          }
          await cdp.send("HeapProfiler.collectGarbage");
          const after = await cdp.send("Memory.getDOMCounters"),
            heapAfter = await cdp.send("Runtime.getHeapUsage");
          assert(after.nodes < before.nodes + 1500);
          assert(after.jsEventListeners < before.jsEventListeners + 100);
          assert(heapAfter.usedSize < heapBefore.usedSize + 8 * 1024 * 1024);
          return { before, after, heapBefore, heapAfter, cycles: 100 };
        },
        info,
      );
      await test(
        "monitoring bounded samples and finite frame collection",
        async () => {
          await visit("/");
          await page.waitForFunction(() => window.VizhaPerformance);
          return await page.evaluate(async () => {
            await VizhaPerformance.sampleFrames(150);
            const r = VizhaPerformance.snapshot();
            if (
              r.samples.length > 100 ||
              !r.samples.some((s) => s.name === "frame-sample")
            )
              throw Error("Invalid sample");
            return r;
          });
        },
        info,
      );
    }
  } finally {
    await context.close();
    await browser.close();
  }
}
await writeFile(
  "performance-results/regression.json",
  JSON.stringify(results, null, 2),
);
if (!allPassed(results)) process.exitCode = 1;
