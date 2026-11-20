import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";

const origin = process.env.AUDIT_URL;
assert(
  origin &&
    (["127.0.0.1", "localhost"].includes(new URL(origin).hostname) ||
      origin === "https://six-batches--vizha-readiness-1a7b6313.netlify.app"),
);
const results = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  let release = () => {};
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() =>
      sessionStorage.setItem("vizha-nav-location-asked", "1"),
    );
    let mode = "drift",
      requests = 0,
      held = false;
    let gate = Promise.resolve();
    await page.route("**/api/storefront/catalogue/**", async (route) => {
      if (!new URL(route.request().url()).searchParams.has("design"))
        return route.continue();
      requests++;
      if (mode === "hold") {
        held = true;
        await gate;
        await route.abort().catch(() => {});
        return;
      }
      if (mode === "drift") {
        const response = await route.fetch();
        const data = await response.json();
        data.products[0].templateRevision = "acceptance-changed-revision";
        return route.fulfill({ response, json: data });
      }
      return route.continue();
    });
    const catalogue = `${origin}/e-invitations/`;
    await page.goto(catalogue);
    await page.locator("[data-ready=true]").waitFor();
    const snapshot = await page
      .locator("[data-catalogue-snapshot]")
      .textContent();
    const products = JSON.parse(snapshot).products;
    assert(products.every((product) => product.templateDocument === null));
    const product = products.find((value) => value.template);
    assert(product, "A published imported template is required");
    assert.equal(requests, 0, "Listing loaded full template documents eagerly");
    const preview = page.locator(`[data-preview="${product.id}"]`).first();
    await preview.click();
    await page
      .locator(".app-notification-message")
      .filter({ hasText: "has changed" })
      .waitFor();
    assert.equal(await page.locator("#content-dialog[open]").count(), 0);
    mode = "pass";
    await preview.click();
    await page.locator('#content-dialog[open][data-view="preview"]').waitFor();
    assert.equal(requests, 2);
    await page.locator(`[data-personalize="${product.id}"]`).click();
    await page
      .locator('#content-dialog[open][data-view="personalize"]')
      .waitFor();
    assert.equal(
      requests,
      2,
      "Personalization did not reuse the verified template",
    );
    await page.locator("#content-dialog .dialog-close").click();
    await page.reload();
    await page.locator("[data-ready=true]").waitFor();
    mode = "hold";
    gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.locator(`[data-preview="${product.id}"]`).first().click();
    for (let i = 0; i < 100 && !held; i++) await page.waitForTimeout(20);
    assert(held, "The on-demand template request was not observed");
    const superseded = page.waitForEvent("requestfailed", {
      predicate: (request) => new URL(request.url()).searchParams.has("design"),
      timeout: 5000,
    });
    await page.keyboard.press("Control+k");
    await page.locator('#content-dialog[open][data-view="search"]').waitFor();
    await superseded;
    release();
    await page.waitForTimeout(100);
    assert.equal(
      await page.locator("#content-dialog[open]").getAttribute("data-view"),
      "search",
    );
    await page.keyboard.press("Escape");
    held = false;
    gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.locator(`[data-preview="${product.id}"]`).first().click();
    for (let i = 0; i < 100 && !held; i++) await page.waitForTimeout(20);
    assert(held);
    const aborted = page.waitForEvent("requestfailed", {
      predicate: (request) => new URL(request.url()).searchParams.has("design"),
      timeout: 5000,
    });
    await page.locator('a[href="/help/"]').first().click();
    await page.waitForURL(`${origin}/help/`);
    await aborted;
    release();
    await page.locator("[data-ready=true]").waitFor();
    assert.equal(await page.locator("#content-dialog[open]").count(), 0);
    assert.equal(await page.locator(".app-notification-message").count(), 0);
    assert.deepEqual(errors, []);
    results.push({
      browser: name,
      status: "PASS",
      checks: [
        "Catalogue snapshot contains metadata only and starts no document requests",
        "Changed revision is rejected without opening a stale invitation",
        "Explicit retry opens preview; personalization reuses the verified document",
        "Search cancels an earlier pending preview without being replaced by its response",
        "Navigation cancels pending template work without late dialogs or errors",
      ],
    });
  } catch (error) {
    results.push({ browser: name, status: "FAIL", error: error.message });
  } finally {
    release();
    await browser.close();
  }
}
const report = {
  status:
    results.length === 3 && results.every((row) => row.status === "PASS")
      ? "PASS"
      : "FAIL",
  origin,
  checkedAt: new Date().toISOString(),
  scope:
    "Actual production browser bundle and public catalogue API; browser-local revision and delay faults. No sign-in, payment, email or customer mutation.",
  results,
};
await mkdir("performance-results", { recursive: true });
await writeFile(
  "performance-results/catalogue-templates.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(JSON.stringify(report));
if (report.status !== "PASS") process.exitCode = 1;
