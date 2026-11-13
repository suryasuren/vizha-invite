import assert from "node:assert/strict";
import { chromium } from "playwright";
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
page.setDefaultTimeout(25000);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
await page.route("**/assets/studio*.css", async (route) => {
  await new Promise((resolve) =>
    setTimeout(
      resolve,
      route.request().url().includes("advanced") ? 1200 : 350,
    ),
  );
  await route.continue();
});
const ready = () => page.locator('[data-ready="true"]').waitFor();
try {
  await page.goto(`${base}/e-invitations/`);
  await ready();
  const marker = await page.evaluate(
    () => (window.routeStyleMarker = Math.random()),
  );
  await page.locator('[data-preview="1"]').first().click();
  await page.locator("[data-personalize]").first().click();
  await page.locator("#quick-template-p1-layer-14").fill("அருண்குமார்");
  const loading = page.waitForRequest("**/assets/studio-advanced.css");
  await page.locator("[data-advanced]").click();
  await loading;
  // The outgoing editor stays visible while the destination styles are pending.
  assert(await page.locator("#content-dialog").isVisible());
  await page.waitForURL("**/studio/**");
  await ready();
  assert.match(await page.locator("#canvas-wrap").textContent(), /அருண்குமார்/);
  assert.equal(await page.evaluate(() => window.routeStyleMarker), marker);
  await page.goBack();
  await page.waitForURL("**/e-invitations/**");
  await ready();
  await page.locator('[data-preview="1"]').first().click();
  await page.locator("[data-personalize]").first().click();
  await page.locator("[data-advanced]").click();
  await page.waitForURL("**/studio/**");
  await ready();
  assert.equal(await page.evaluate(() => window.routeStyleMarker), marker);
  await page.reload();
  await ready();
  assert.match(await page.locator("#canvas-wrap").textContent(), /அருண்குமார்/);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: staggered stylesheet loads, no blank intermediate page, warm navigation, direct reload, preserved edits, and no React console errors.",
  );
} finally {
  await browser.close();
}
