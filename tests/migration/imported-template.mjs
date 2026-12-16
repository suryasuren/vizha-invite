import { finishEditorSteps } from "../helpers/editor-steps.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";
import jsQR from "../../src/features/studio/vendor/jsQR.cjs";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
await mkdir("performance-results", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 2,
});
await context.addInitScript(() =>
  sessionStorage.setItem("vizha-nav-location-asked", "1"),
);
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400 && r.url().startsWith(base))
    errors.push(`${r.status()} ${r.url()}`);
});
const ready = () => page.locator('[data-ready="true"]').waitFor();
const field = (id) => page.locator(`#quick-template-${id}`);
const flip = async (index) => {
  await page.locator(`[data-invitation-page="${index}"]`).click();
  await page.waitForFunction(
    () =>
      !document
        .querySelector(".invitation-preview-frame")
        ?.hasAttribute("aria-busy"),
  );
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(
    () =>
      !document
        .querySelector(".invitation-preview-frame")
        .getAnimations({ subtree: true })
        .some((a) => a.playState === "running"),
  );
  assert.equal(
    await page
      .locator(`[data-invitation-page="${index}"]`)
      .getAttribute("aria-pressed"),
    "true",
  );
};
const visitCart = async () => {
  await finishEditorSteps(page);
  await page.locator("[data-quick-add]").click();
  await page.locator('[data-quick-add][data-cart-state="saved"]').waitFor();
  assert(await page.locator("#content-dialog").isVisible());
  await page.locator(".dialog-close").click();
  await page.goto(`${base}/cart/`);
  await ready();
  assert.equal(await page.locator("[data-cart-item]").count(), 1);
};
try {
  await page.goto(`${base}/e-invitations/?design=1&language=en`);
  await ready();
  await page.locator("[data-personalize]").first().waitFor();
  assert.equal(await page.locator("[data-preview-language]").count(), 0);
  await flip(1);
  assert.match(
    await page.locator(".invitation-preview-frame").textContent(),
    /16.11.2026/,
  );
  await page.screenshot({
    path: "performance-results/imported-details-desktop.png",
  });
  for (const [id, url] of [
    ["p2-layer-33", "https://maps.app.goo.gl/4SRTQ7qM1Th8YvxC6"],
    ["p2-layer-43", "https://maps.app.goo.gl/o1VTPDpZ9DouDzpZ6"],
  ]) {
    const png = await page
      .locator(`.invitation-preview-frame [data-layer="${id}"]`)
      .screenshot();
    const { data, info } = await sharp(png)
      .resize({ width: 300, kernel: "nearest" })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    assert.equal(
      jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data,
      url,
    );
  }

  await page.locator("[data-personalize]").first().click();
  await page.locator("#quick-date-p2-layer-27").fill("2026-11-20");
  await finishEditorSteps(page);
  await field("p2-layer-33").fill("javascript:alert(1)");
  await finishEditorSteps(page);
  await page.locator("[data-quick-add]").click();
  assert.equal(
    await page.locator('[data-quick-add][data-cart-state="saved"]').count(),
    0,
  );
  await field("p2-layer-33").fill("https://maps.app.goo.gl/4SRTQ7qM1Th8YvxC6");
  await flip(0);
  await field("p1-layer-14").fill("அருண்குமார்");
  await flip(1);
  assert.equal(
    await page.locator("#quick-date-p2-layer-27").inputValue(),
    "2026-11-20",
  );
  await visitCart();
  await page.reload();
  await ready();
  await page.locator("[data-cart-edit]").click();
  await flip(1);
  assert.equal(
    await page.locator("#quick-date-p2-layer-27").inputValue(),
    "2026-11-20",
  );
  await flip(0);
  assert.equal(await field("p1-layer-14").inputValue(), "அருண்குமார்");
  await page.locator("[data-advanced]").click();
  await page.waitForURL("**/studio/**");
  await ready();
  await page.locator('.studio-tabs [data-tab="layers"]').click();
  await page.locator('button[data-select="p1-layer-14"]').waitFor();
  assert.equal(await page.locator('[data-tool="page"]').count(), 2);
  await page.locator('button[data-select="p1-layer-14"]').click();
  await page.locator('textarea[data-prop="text"]').fill("கார்த்திகேயன்");
  await page.locator('textarea[data-prop="text"]').press("Tab");
  assert.equal(
    await page.locator('[data-prop="font"]').inputValue(),
    "Invitation Tamil",
  );
  await page.getByText("More text options", { exact: true }).click();
  await page.locator('[data-tool="inline-text"]').click();
  const inline = page.getByRole("textbox", {
    name: "Edit Groom’s name",
    exact: true,
  });
  await inline.fill("சரவணகுமார்");
  await inline.press("Tab");
  assert.match(await page.locator("#canvas-wrap").textContent(), /சரவணகுமார்/);

  await page
    .locator('[data-tool="page"]')
    .filter({ hasText: "Celebration details" })
    .click();
  assert.match(await page.locator("#canvas-wrap").textContent(), /20.11.2026/);
  await page.locator("#add-to-cart-button").click();
  await page.waitForURL("**/cart/");
  await ready();
  assert.equal(await page.locator("[data-cart-item]").count(), 1);
  await page.locator("[data-cart-edit]").click();
  await page.waitForURL("**/studio/**");
  await ready();
  await page.locator('[data-tool="page"]').filter({ hasText: "Cover" }).click();
  assert.match(await page.locator("#canvas-wrap").textContent(), /சரவணகுமார்/);
  await page.screenshot({
    path: "performance-results/imported-studio-desktop.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/e-invitations/?design=1&language=ta`);
  await ready();
  await flip(1);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({
    path: "performance-results/imported-details-mobile.png",
  });
  await page.locator("[data-personalize]").first().click();
  await field("p2-layer-27").waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({
    path: "performance-results/imported-editor-mobile.png",
  });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: both pages, Tamil fallback, URL validation, live text, cart reload, basic re-edit, Studio handoff, Studio save/re-edit, mobile overflow, no browser errors.",
  );
} finally {
  await browser.close();
}
