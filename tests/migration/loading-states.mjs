import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "playwright";
import { authenticateTestContext, seedTestCart } from "../helpers/test-auth.ts";

const origin = process.env.AUDIT_URL;
assert.equal(new URL(origin).hostname, "127.0.0.1");
const directory = "performance-results/loading-states";
await mkdir(directory, { recursive: true });
const results = [];
function gate() {
  let release;
  const promise = new Promise((resolve) => {
    release = resolve;
  });
  return { promise, release };
}
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    for (const width of name === "chromium" ? [390, 768, 1440] : [390, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 1000 },
        reducedMotion: "reduce",
      });
      await context.addInitScript(() => {
        sessionStorage.setItem("vizha-nav-location-asked", "1");
        localStorage.setItem("vow-and-bloom-saved-v1", "[1]");
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const cart = gate(),
        catalogue = gate(),
        orders = gate(),
        navigation = gate();
      try {
        await authenticateTestContext(context, origin);
        await seedTestCart(context, origin);
        await page.route("**/api/cart/", async (route) => {
          await cart.promise;
          await route.continue();
        });
        await page.goto(origin + "/cart/", { waitUntil: "domcontentloaded" });
        // WebKit can briefly expose both React's server fallback and streamed
        // subtree. Measure only after hydration has resolved that boundary.
        await page.waitForFunction(
          () => document.querySelectorAll("#cart-layout").length === 1,
        );
        await page.locator("#cart-layout[data-cart-loading]").waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert(await page.locator("#cart-layout").evaluate((el) => el.inert));
        const before = await page.locator(".cart-summary").boundingBox();
        await page.screenshot({
          path: `${directory}/${name}-${width}-cart-loading.png`,
        });
        cart.release();
        await page.locator('[data-ready="true"]').waitFor();
        await page.waitForFunction(
          () =>
            !document
              .querySelector("#cart-layout")
              .hasAttribute("data-cart-loading"),
        );
        const after = await page.locator(".cart-summary").boundingBox();
        assert(Math.abs(before.width - after.width) < 0.5);
        assert(Math.abs(before.x - after.x) < 0.5);
        assert.equal(
          await page.locator("#cart-layout").evaluate((el) => el.inert),
          false,
        );
        assert.equal(
          await page.locator("#cart-items .vz-skeleton-block").count(),
          0,
        );
        await page.screenshot({
          path: `${directory}/${name}-${width}-cart-loaded.png`,
        });

        await page.route("**/api/storefront/catalogue/**", async (route) => {
          await catalogue.promise;
          await route.continue();
        });
        await page.route("**/api/orders/**", async (route) => {
          await orders.promise;
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({
              error: "Orders are temporarily unavailable.",
              code: "UNAVAILABLE",
            }),
          });
        });
        await page.goto(origin + "/account/#saved", {
          waitUntil: "domcontentloaded",
        });
        await page.locator('[data-ready="true"]').waitFor();
        const saved = page.locator("#saved-designs .saved-design").first();
        const savedBefore = await saved.boundingBox();
        assert.equal(
          await page.locator("#saved-designs .saved-design").count(),
          1,
        );
        await page.screenshot({
          path: `${directory}/${name}-${width}-saved-loading.png`,
        });
        catalogue.release();
        await page.waitForFunction(
          () => !document.querySelector("#saved-designs .vz-skeleton-block"),
        );
        const savedAfter = await saved.boundingBox();
        assert(Math.abs(savedBefore.width - savedAfter.width) < 0.5);
        assert(Math.abs(savedBefore.x - savedAfter.x) < 0.5);
        const savedImage = saved.locator("img");
        await savedImage.scrollIntoViewIfNeeded();
        const media = await savedImage.evaluate(async (image) => {
          await image.decode();
          return {
            source: image.currentSrc,
            width: image.naturalWidth,
            renderedWidth: image.getBoundingClientRect().width,
          };
        });
        assert.equal(new URL(media.source).pathname, "/_next/image/");
        assert(media.width >= media.renderedWidth && media.width <= 640);
        await page.evaluate(() => {
          location.hash = "orders";
        });
        await page.locator("#panel-orders:not([hidden])").waitFor();
        assert.equal(
          await page.locator("#account-orders .account-order-card").count(),
          1,
        );
        orders.release();
        await page
          .getByRole("button", { name: "Try again", exact: true })
          .waitFor();
        assert.equal(
          await page.locator("#account-orders .vz-skeleton-block").count(),
          0,
        );
        assert.match(
          await page.locator("#account-orders").textContent(),
          /temporarily unavailable/,
        );

        await page.goto(origin + "/");
        await page.locator('[data-ready="true"]').waitFor();
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const deferred = await page
          .locator("img[data-deferred-src]")
          .evaluateAll((images) =>
            images.map((image) => ({
              transform: getComputedStyle(image).transform,
              motion: image
                .getAnimations()
                .flatMap((animation) => animation.effect.getKeyframes())
                .some((frame) => "transform" in frame),
            })),
          );
        assert(
          deferred.length > 0,
          "Exercise actual offscreen invitation placeholders",
        );
        // Existing decorative rotations remain; loading must not animate them.
        assert(deferred.every((image) => !image.motion));
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.route("**/refunds/**", async (route) => {
          await navigation.promise;
          await route.continue();
        });
        const link = page.locator('a[href="/refunds/"]').first();
        await link.evaluate((el) => {
          el.href = "/refunds/?loading-check=1";
        });
        await link.click({ noWaitAfter: true });
        await page.locator("[data-route-pending]").waitFor();
        assert.equal(await page.locator(".vz-route-loading").count(), 0);
        assert(await page.locator(".site-header").isVisible());
        assert(await page.locator(".vh-invite").isVisible());
        assert.equal(
          await link.evaluate(
            (el) => getComputedStyle(el, "::after").animationName,
          ),
          "none",
        );
        navigation.release();
        await page.waitForURL("**/refunds/**");
        await page.locator('[data-ready="true"]').waitFor();
        assert.equal(await page.locator("[data-route-pending]").count(), 0);
        await page.goBack();
        await page.locator('[data-ready="true"]').waitFor();
        assert.equal(await page.locator("[data-route-pending]").count(), 0);
        assert.deepEqual(errors, []);
        results.push({
          browser: name,
          width,
          status: "PASS",
          cartColumnsStable: true,
          savedColumnsStable: true,
          errorStopsLoading: true,
          navigationRetained: true,
          savedImage: media,
          stableDeferredImages: deferred.length,
        });
        console.log(name, width, "loading states PASS");
      } finally {
        for (const pending of [cart, catalogue, orders, navigation])
          pending.release();
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await writeFile(
      `${directory}/results.json`,
      JSON.stringify(results, null, 2) + "\n",
    );
  }
}
