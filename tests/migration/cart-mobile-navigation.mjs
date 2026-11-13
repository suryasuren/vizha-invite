import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
await mkdir("performance-results", { recursive: true });
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() =>
      sessionStorage.setItem("vizha-nav-location-asked", "1"),
    );
    await page.goto(`${base}/e-invitations/`);
    await page.locator("[data-ready=true]").waitFor();
    await page.locator('[data-preview="1216"]').first().click();
    await page.locator("[data-personalize]").first().click();
    await page.locator("[data-quick-add]").click();
    await page.locator('[data-cart-state="saved"]').waitFor();
    await page.locator(".dialog-close").click();
    await page.evaluate(() => {
      window.__navigationMarker = "same-document";
    });
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let requested;
    const request = new Promise((resolve) => {
      requested = resolve;
    });
    await page.route("**/assets/cart.css", async (route) => {
      const response = await route.fetch();
      requested();
      await gate;
      await route.fulfill({ response });
    });
    await page.getByRole("link", { name: "Shopping bag", exact: true }).click();
    await request;
    // Keep the previous screen painted while the new route's CSS is stalled.
    await page.waitForTimeout(500);
    assert(
      await page.locator('[data-preview="1216"]').first().isVisible(),
      "Outgoing catalogue disappeared while cart styles were loading",
    );
    assert.equal(
      await page.evaluate(
        () => getComputedStyle(document.querySelector("main")).visibility,
      ),
      "visible",
    );
    release();
    await page.waitForURL("**/cart/");
    await page.locator(".cart-item").waitFor();
    await page.locator("[data-ready=true]").waitFor();
    assert.equal(
      await page.evaluate(() => window.__navigationMarker),
      "same-document",
    );
    await page.unroute("**/assets/cart.css");
    for (const width of [320, 390, 430, 540, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      const geometry = await page.evaluate(() => {
        const box = (selector) =>
          document.querySelector(selector).getBoundingClientRect();
        const item = box(".cart-item"),
          art = box(".cart-art"),
          actions = box(".cart-item-actions");
        const options = [
          ...document.querySelectorAll(".cart-payment-options label"),
        ].map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, width: r.width, height: r.height };
        });
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          artGap: art.y - item.y,
          actionsTop: actions.y,
          artTop: art.y,
          options,
        };
      });
      assert(!geometry.overflow, `${name} ${width}: horizontal overflow`);
      if (width <= 600) {
        assert(geometry.artGap <= 20, `${width}: blank space above invitation`);
        assert(
          Math.abs(geometry.actionsTop - geometry.artTop) <= 2,
          `${width}: actions aren't aligned with invitation`,
        );
        assert.equal(geometry.options[0].y, geometry.options[1].y);
        assert.equal(geometry.options[2].y, geometry.options[3].y);
        assert(geometry.options[2].y > geometry.options[0].y);
        assert(geometry.options.every((option) => option.height >= 44));
      }
      await page.screenshot({
        path: `performance-results/cart-compact-${name}-${width}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${name}: delayed route styles preserve the outgoing screen; compact cart at 5 widths`,
    );
  } finally {
    await browser.close();
  }
}
