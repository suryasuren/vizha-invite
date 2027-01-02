import { finishEditorSteps } from "../helpers/editor-steps.mjs";
import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { installAxe } from "../helpers/accessibility.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import { authenticateTestContext } from "../helpers/test-auth.ts";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["127.0.0.1", "localhost"].includes(new URL(base).hostname));
await mkdir("performance-results", { recursive: true });
const results = [];
for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await engine.launch(
    name === "chromium" ? { channel: "chrome" } : {},
  );
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await context.addInitScript(() =>
    sessionStorage.setItem("vizha-nav-location-asked", "1"),
  );
  const { email } = await authenticateTestContext(context, base);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const ready = () => page.locator("[data-ready=true]").waitFor();
  const check = async (title, fn) => {
    try {
      await fn();
      results.push({ browser: name, title, status: "PASS" });
    } catch (error) {
      results.push({
        browser: name,
        title,
        status: "FAIL",
        error: error.stack,
      });
    }
    await writeFile(
      "performance-results/cart.json",
      JSON.stringify(results, null, 2),
    );
    console.log(results.at(-1).status, name, title, results.at(-1).error || "");
    if (results.at(-1).status === "FAIL") throw new Error(`${name}: ${title}`);
  };
  try {
    await check("dedicated empty cart and header navigation", async () => {
      await page.goto(`${base}/e-invitations/`);
      await ready();
      await page
        .getByRole("link", { name: "Shopping bag", exact: true })
        .click();
      await page.waitForURL("**/cart/");
      await ready();
      assert.equal(await page.locator("#content-dialog[open]").count(), 0);
      assert(await page.locator(".cart-empty").isVisible());
      assert.equal(await page.locator("#cart-layout").isVisible(), false);
    });
    await check(
      "saved invitation, exclusive GST and delivery to the signed-in email",
      async () => {
        await page.locator(".cart-empty a").click();
        await page.waitForURL("**/e-invitations/");
        await ready();
        await page.locator('[data-preview="1"]').first().click();
        await page.locator("[data-personalize]").first().click();
        await page
          .locator('[data-wording="template-p1-layer-14"]')
          .fill("Ananya");
        await finishEditorSteps(page);
        await page.locator("[data-quick-add]").click();
        await page.locator('[data-cart-state="saved"]').waitFor();
        assert.equal(new URL(page.url()).pathname, "/e-invitations/");
        assert(await page.locator("#content-dialog").isVisible());
        await page.locator(".dialog-close").click();
        await page
          .getByRole("link", { name: "Shopping bag", exact: true })
          .click();
        await page.waitForURL("**/cart/");
        await ready();
        assert.match(
          await page.locator("[data-cart-item]").innerText(),
          /Ananya/,
        );
        assert.equal(
          await page.locator("#cart-subtotal").innerText(),
          "₹249.00",
        );
        assert.equal(await page.locator("#cart-tax").innerText(), "₹44.82");
        assert.equal(await page.locator("#cart-total").innerText(), "₹293.82");
        assert.equal(
          await page
            .locator(".cart-summary-heading #cart-total-label")
            .innerText(),
          "Total including GST",
        );
        assert(await page.locator("#cart-pay-lock").isVisible());
        assert(await page.locator("#cart-digital-delivery-row").isVisible());
        assert.match(
          await page.locator("#cart-digital-delivery-row").innerText(),
          /Included/,
        );
        assert.equal(
          await page.locator("#cart-shipping-row").isVisible(),
          false,
        );
        const note = page.locator("#cart-delivery-note");
        assert(await note.isVisible());
        assert.match(
          await note.innerText(),
          /approved test accounts receive invitations by email/i,
        );
        assert.equal(
          await page.locator("#cart-delivery-email").textContent(),
          email,
        );
        assert.doesNotMatch(
          await note.innerText(),
          /Quality Customer|9876543210/,
        );
        assert.equal(
          await page
            .locator(
              "#cart-edit-details, #cart-contact-summary, #cart-details-dialog, #cart-contact-form",
            )
            .count(),
          0,
        );
        assert.match(await page.locator("#cart-pay").innerText(), /293.82/);
        assert.equal(
          await page.evaluate(
            (customerEmail) =>
              Object.keys(localStorage).some((k) =>
                localStorage.getItem(k).includes(customerEmail),
              ),
            email,
          ),
          false,
        );
        await page.locator(".cart-coupon-disclosure summary").click();
        await page.locator("#cart-coupon").fill("NOTAPPROVED");
        await page.locator(".cart-coupon-disclosure summary").click();
        assert.equal(await page.locator("#cart-coupon").isVisible(), false);
        await page.locator(".cart-coupon-disclosure summary").focus();
        await page.keyboard.press("Enter");
        assert(await page.locator("#cart-coupon").isVisible());
        assert.equal(
          await page.locator("#cart-coupon").inputValue(),
          "NOTAPPROVED",
        );
        await page.locator("#cart-coupon-form button").click();
        assert.match(
          await page.locator("#cart-coupon-status").innerText(),
          /isn’t available/,
        );
        assert.equal(await page.locator("#cart-total").innerText(), "₹293.82");
      },
    );
    await check(
      "edit again updates the same item and retains the delivery email on reload",
      async () => {
        await page.locator("[data-cart-edit]").click();
        assert.equal(new URL(page.url()).pathname, "/cart/");
        assert.equal(
          await page
            .locator('[data-wording="template-p1-layer-14"]')
            .inputValue(),
          "Ananya",
        );
        await page
          .locator('[data-wording="template-p1-layer-14"]')
          .fill("Anika");
        await finishEditorSteps(page);
        await page.locator("[data-quick-add]").click();
        await page.locator('[data-cart-state="saved"]').waitFor();
        assert(await page.locator("#content-dialog").isVisible());
        assert.equal(new URL(page.url()).pathname, "/cart/");
        await page.locator(".dialog-close").click();
        await page.locator("#content-dialog").waitFor({ state: "hidden" });
        await page.waitForFunction(() =>
          document.activeElement.hasAttribute("data-cart-edit"),
        );
        assert.equal(await page.locator("[data-cart-item]").count(), 1);
        assert.match(
          await page.locator("[data-cart-item]").innerText(),
          /Anika/,
        );
        assert.equal(await page.locator("#cart-reviewed").count(), 0);
        await page.reload();
        await ready();
        assert.equal(
          await page.locator("#cart-delivery-email").textContent(),
          email,
        );
      },
    );
    await check(
      "desktop, tablet and phone layouts plus accessibility",
      async () => {
        for (const width of [1920, 1440, 1024, 768, 390, 320]) {
          await page.setViewportSize({ width, height: 1000 });
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          });
          await page.screenshot({
            path: `performance-results/cart-${name}-${width}.png`,
            fullPage: true,
            animations: "disabled",
          });
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollWidth),
            width,
          );
          const button = await page.locator("#cart-pay").boundingBox();
          assert(button && button.x >= 0 && button.x + button.width <= width);
          const summary = page.locator(".cart-summary");
          assert(
            await summary.evaluate((el) => el.scrollWidth <= el.clientWidth),
          );
          assert(
            await summary
              .locator("img")
              .evaluate((img) => img.naturalWidth > 0),
          );
          await summary.screenshot({
            path: `performance-results/summary-${name}-${width}.png`,
            animations: "disabled",
          });
          if (width > 1100) {
            const canvas = await page.locator(".cart-page").boundingBox();
            assert(Math.abs(canvas.width - width * 0.8) < 1);
          }
          await installAxe(page);
          const violations = await page.evaluate(async () =>
            (
              await window.axe.run(document.querySelector("#main"), {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21aa"],
                },
              })
            ).violations.map((v) => ({
              id: v.id,
              nodes: v.nodes.map((n) => n.target),
            })),
          );
          assert.deepEqual(violations, []);
          assert(
            await page
              .locator("#cart-delivery-note")
              .evaluate((el) => el.scrollWidth <= el.clientWidth),
          );
          if ([1440, 390, 320].includes(width))
            await page.locator("#cart-delivery-note").screenshot({
              path: `performance-results/delivery-${name}-${width}.png`,
              animations: "disabled",
            });
        }
        await page.locator(".menu-toggle").click();
        await page
          .locator("#menu-dialog")
          .getByRole("link", { name: "Your cart" })
          .click();
        await page.locator("#menu-dialog").waitFor({ state: "hidden" });
        assert.equal(new URL(page.url()).pathname, "/cart/");
      },
    );
    await check("five invitations fit the compact summary", async () => {
      const fixture = async (route) => {
        const response = await route.fetch();
        const cart = await response.json();
        cart.items = Array.from({ length: 5 }, (_, index) => ({
          ...cart.items[0],
          id: `summary-fixture-${index}`,
        }));
        await route.fulfill({ json: cart });
      };
      await page.route("**/api/cart/", fixture);
      try {
        await page.reload();
        await ready();
        assert.equal(
          await page.locator("#cart-total").innerText(),
          "₹1,469.10",
        );
        assert.match(await page.locator("#cart-pay").innerText(), /1,469.10/);
        assert(
          await page
            .locator("#cart-total")
            .evaluate(
              (el) =>
                el.clientHeight <=
                Math.ceil(parseFloat(getComputedStyle(el).lineHeight)),
            ),
        );
      } finally {
        await page.unroute("**/api/cart/", fixture);
      }
    });
    await check(
      "cross-tab removal refreshes totals on focus; server failure retries",
      async () => {
        const other = await context.newPage();
        await other.goto(`${base}/cart/`);
        await other.locator("[data-ready=true]").waitFor();
        await other.locator("[data-cart-remove]").click();
        await page.bringToFront();
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await page.locator(".cart-empty").waitFor();
        assert.equal(await page.locator("#cart-layout").isVisible(), false);
        assert.equal(
          await page.locator("#cart-delivery-email").textContent(),
          "",
        );
        await other.close();
        await page.route("**/api/cart/", (route) =>
          route.fulfill({
            status: 503,
            json: { error: "Cart temporarily unavailable." },
          }),
        );
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await page.locator("[data-cart-retry]").waitFor();
        await page.unroute("**/api/cart/");
        await page.locator("[data-cart-retry]").click();
        await page.locator(".cart-empty a").waitFor();
        assert.deepEqual(errors, []);
      },
    );
  } finally {
    await browser.close();
  }
}
await writeFile(
  "performance-results/cart.json",
  JSON.stringify(results, null, 2),
);
if (results.some((r) => r.status === "FAIL")) process.exitCode = 1;
