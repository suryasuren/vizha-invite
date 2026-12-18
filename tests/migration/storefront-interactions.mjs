import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { authenticateTestContext } from "../helpers/test-auth.ts";
import { finishEditorSteps } from "../helpers/editor-steps.mjs";

const base = process.env.AUDIT_URL;
assert.equal(new URL(base).hostname, "127.0.0.1");

for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const startup = Promise.withResolvers();
  const session = Promise.withResolvers();
  const continuation = Promise.withResolvers();
  const write = Promise.withResolvers();
  try {
    await authenticateTestContext(context, base);
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() =>
      sessionStorage.setItem("vizha-nav-location-asked", "1"),
    );
    const requested = Promise.withResolvers();
    await page.route("**/_next/static/chunks/*.js", async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      if (body.includes("fs-slide-end")) {
        requested.resolve();
        await startup.promise;
      }
      await route.fulfill({ response, body });
    });
    await page.route("**/api/session/", async (route) => {
      await session.promise;
      await route.continue();
    });
    await page.goto(base + "/e-invitations/", {
      waitUntil: "domcontentloaded",
    });
    await Promise.race([requested.promise, page.waitForTimeout(5000)]);
    // Use the real first card and delay summary pages behind it.
    const summary = await page
      .locator("[data-catalogue-snapshot]")
      .evaluate((el) => {
        const data = JSON.parse(el.textContent);
        data.hasMore = true;
        el.textContent = JSON.stringify(data);
        return data;
      });
    const seed = summary.products[0];
    const pages = [];
    await page.route("**/api/storefront/catalogue/**", async (route) => {
      const query = new URL(route.request().url()).searchParams;
      if (query.has("design")) return route.continue();
      assert.equal(query.get("summary"), "true");
      const number = Number(query.get("page"));
      pages.push(number);
      await continuation.promise;
      const products = Array.from({ length: 50 }, (_, i) => ({
        ...seed,
        id: 10000 + number * 50 + i,
      }));
      await route.fulfill({
        json: { ...summary, page: number, hasMore: number < 11, products },
      });
    });
    const card = await page
      .locator("#product-grid [data-preview]")
      .first()
      .elementHandle();
    await card.click();
    startup.resolve();
    await page.locator('#content-dialog[open][data-view="preview"]').waitFor();
    assert.equal(new URL(page.url()).pathname, "/e-invitations/");
    assert.deepEqual(pages, [2]);
    const image = await page
      .locator(".invitation-preview-frame img")
      .first()
      .elementHandle();
    await page.locator("[data-personalize]").first().click();
    const input = page.locator("#quick-template-p1-layer-14");
    await input.fill("Sent wording");
    assert(
      await image.evaluate((el) => el.isConnected),
      "Typing replaced a decoded illustration",
    );
    continuation.resolve();
    await page.waitForFunction(
      () =>
        document.querySelectorAll("#product-grid [data-preview]").length >= 501,
    );
    assert(
      await card.evaluate((el) => el.isConnected),
      "Loading more detached the original card",
    );
    assert.equal(pages.length, 10);
    assert.equal(await input.inputValue(), "Sent wording");
    await finishEditorSteps(page);
    const add = page.locator("[data-quick-add]");
    let writes = 0;
    await page.route("**/api/cart/items/**", async (route) => {
      writes++;
      await write.promise;
      await route.continue();
    });
    const put = page.waitForRequest(
      (request) =>
        request.method() === "PUT" &&
        request.url().includes("/api/cart/items/"),
    );
    await add.click();
    session.resolve();
    const request = await put;
    assert.equal(
      request.postDataJSON().item.basic.templateValues["p1-layer-14"],
      "Sent wording",
    );
    await page.locator('[data-step-index="0"]').click();
    await input.fill("Newer draft");
    write.resolve();
    await page.waitForFunction(
      () =>
        document.querySelector("[data-quick-add]").getAttribute("aria-busy") ===
        "false",
    );
    assert.equal(await input.inputValue(), "Newer draft");
    assert.equal(await add.getAttribute("data-cart-state"), null);
    assert.match(await add.textContent(), /Update cart/);
    await finishEditorSteps(page);
    await add.click();
    await page.locator('[data-cart-state="saved"]').waitFor();
    assert.equal(writes, 2);
    const cart = await (await context.request.get(base + "/api/cart/")).json();
    assert.equal(cart.items.length, 1);
    assert.equal(
      cart.items[0].basic.templateValues["p1-layer-14"],
      "Newer draft",
    );
    assert.deepEqual(errors, []);
    console.log(
      name,
      "early preview, 500 additional summaries, stable artwork, delayed cart update PASS",
    );
  } finally {
    for (const gate of [startup, session, continuation, write]) gate.resolve();
    await browser.close();
  }
}
