import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5173";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
await context.addInitScript(() =>
  sessionStorage.setItem("vizha-nav-location-asked", "1"),
);
const page = await context.newPage();
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const stopped = () =>
  page.waitForFunction(() => {
    const frame = document.querySelector(".invitation-preview-frame");
    return (
      frame &&
      !frame.hasAttribute("aria-busy") &&
      !frame
        .getAnimations({ subtree: true })
        .some((a) => a.playState === "running") &&
      !document
        .querySelector(".invitation-page-controls")
        .getAnimations({ subtree: true })
        .some((a) => a.playState === "running")
    );
  });
const source = "src/components/PageSurface.tsx";
let original, probe;
try {
  await page.goto(`${base}/e-invitations/`);
  await page.locator('[data-ready="true"]').waitFor();
  await page.locator('[data-preview="1"]').first().click();
  await page.locator("[data-personalize]").first().click();
  await page.locator("#quick-template-p1-layer-14").fill("சரவணகுமார்");
  await stopped();
  await page.locator('[data-invitation-page="1"]').click();
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .some(
        (a) => a.id === "vizha-invitation-page" && a.playState === "running",
      ),
  );
  assert.equal(await page.locator(".invitation-page-outgoing").count(), 1);
  assert(
    await page
      .locator(".invitation-page-controls")
      .evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .some((a) => a.transitionProperty === "transform"),
      ),
  );
  await stopped();
  assert(
    await page.locator(".invitation-page-controls").evaluate((el) => {
      const style = getComputedStyle(el, "::before");
      const shift = new DOMMatrixReadOnly(style.transform).m41;
      return Math.abs(shift - parseFloat(style.width) - 2) < 1;
    }),
  );
  assert.equal(await page.locator(".invitation-page-outgoing").count(), 0);
  await page.locator("#quick-template-p2-layer-27").fill("20.11.2026");
  // Interrupt both directions and edit during the last transition.
  for (const i of [0, 1, 0, 1])
    await page.locator(`[data-invitation-page="${i}"]`).click();
  await page.locator("#quick-template-p2-layer-27").fill("21.11.2026");
  await stopped();
  assert.equal(
    await page.locator(".invitation-preview-frame > .live-invitation").count(),
    1,
  );
  assert.match(
    await page.locator(".invitation-preview-frame").textContent(),
    /21.11.2026/,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator('[data-invitation-page="0"]').click();
  await stopped();
  assert(
    !(await page.evaluate(() =>
      document.getAnimations().some((a) => a.id === "vizha-invitation-page"),
    )),
  );
  assert.equal(
    await page.locator("#quick-template-p1-layer-14").inputValue(),
    "சரவணகுமார்",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-invitation-page="1"]').click();
  await stopped();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({
    path: "performance-results/invitation-slide-mobile.png",
  });
  await page.locator('[data-invitation-page="0"]').click();
  await stopped();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({
    path: "performance-results/invitation-slide-desktop.png",
  });
  if (process.env.CHECK_REFRESH === "1") {
    // Exercise actual Next Fast Refresh with retained imperative dialog contents.
    original = await readFile(source, "utf8");
    probe = original.replace(
      "const warmed = new Set<string>();",
      "const warmed = new Set<string>(); // invitation session refresh regression",
    );
    assert.notEqual(probe, original);
    await page
      .locator("#quick-template-p1-layer-14")
      .evaluate((el) => (el.dataset.refreshProbe = "before"));
    await writeFile(source, probe);
    await page.waitForFunction(() => {
      const field = document.querySelector("#quick-template-p1-layer-14");
      return field && field.dataset.refreshProbe !== "before";
    });
    assert.equal(
      await page.locator("#quick-template-p1-layer-14").inputValue(),
      "சரவணகுமார்",
    );
  }
  await page.locator("[data-advanced]").click();
  await page.waitForURL("**/studio/**");
  await page.locator('[data-ready="true"]').waitFor();
  assert.match(await page.locator("#canvas-wrap").textContent(), /சரவணகுமார்/);
  await page
    .locator('[data-tool="page"]')
    .filter({ hasText: "Celebration details" })
    .click();
  assert.match(await page.locator("#canvas-wrap").textContent(), /21.11.2026/);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: catalogue click, bidirectional slide, rapid interruption, live edits, reduced motion, Studio handoff" +
      (original ? ", actual Fast Refresh session recovery" : ""),
  );
} finally {
  await browser.close();
  if (original && (await readFile(source, "utf8")) === probe)
    await writeFile(source, original);
}
