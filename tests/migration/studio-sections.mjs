import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5173";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const primary = (name) => page.locator(`.studio-tabs [data-tab="${name}"]`);
const add = (name) => page.locator(`#add-tools [data-tab="${name}"]`);
const layers = () => page.locator("#canvas-wrap [data-layer]").count();
try {
  await page.goto(`${base}/studio/?design=1&language=ta`);
  await page.locator('[data-ready="true"]').waitFor();
  assert.deepEqual(
    await page.locator(".studio-tabs button").allTextContents(),
    ["Details", "Layers", "Pages", "Add"],
  );
  assert.equal(await primary("details").getAttribute("aria-pressed"), "true");
  assert(await page.locator("#details-panel").isVisible());
  assert.equal(
    await page
      .locator('[data-tab="projects"],#projects-panel,#project-import')
      .count(),
    0,
  );
  await page.locator('[data-detail="p1-layer-14"]').fill("அருண்குமார்");
  await page.locator('[data-detail="p1-layer-14"]').press("Tab");
  assert.match(await page.locator("#canvas-wrap").textContent(), /அருண்குமார்/);
  await primary("layers").click();
  assert(await page.locator("#layer-list").isVisible());
  await primary("pages").click();
  assert(await page.locator("#pages-panel").isVisible());
  await primary("insert").click();
  assert.deepEqual(await page.locator("#add-tools button").allTextContents(), [
    "Text",
    "Elements",
    "Photos",
    "QR code",
  ]);
  assert(await page.locator("#text-panel").isVisible());
  let count = await layers();
  await page.locator('[data-text-quick="heading"]').click();
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll("#canvas-wrap [data-layer]").length ===
      expected,
    ++count,
  );
  await add("add").click();
  await page.locator("#decoration-list [data-decoration]").first().click();
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll("#canvas-wrap [data-layer]").length ===
      expected,
    ++count,
  );
  await add("photos").click();
  await page
    .locator("#image-upload")
    .setInputFiles("public/assets/vow-and-bloom/silk-and-temple.webp");
  await page.locator("[data-use-photo]").first().waitFor();
  // Upload places the new photo; the gallery also allows adding another copy.
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll("#canvas-wrap [data-layer]").length ===
      expected,
    ++count,
  );
  await add("qr").click();
  await page.locator("#qr-value").fill("https://maps.google.com/?q=Erode");
  await page.locator("#qr-generate").click();
  await page.locator("#qr-insert").click();
  await page.waitForFunction(
    (expected) =>
      document.querySelectorAll("#canvas-wrap [data-layer]").length ===
      expected,
    ++count,
  );
  assert.equal(await primary("insert").getAttribute("aria-pressed"), "true");
  await primary("details").click();
  assert(await page.locator("#add-tools").isHidden());
  await primary("insert").click();
  assert(await page.locator("#qr-panel").isVisible());
  await page.screenshot({ path: "performance-results/studio-add-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-mobile="tools"]').click();
  for (const name of ["details", "layers", "pages", "insert"]) {
    await primary(name).click();
    assert.equal(await primary(name).getAttribute("aria-pressed"), "true");
  }
  for (const name of ["text", "add", "photos", "qr"]) {
    await add(name).click();
    assert(await page.locator(`#${name}-panel`).isVisible());
  }
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({ path: "performance-results/studio-add-mobile.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: four primary sections, Details default, text/element/photo/QR insertion, remembered Add section, Projects removed, mobile panels and no console errors.",
  );
} finally {
  await browser.close();
}
