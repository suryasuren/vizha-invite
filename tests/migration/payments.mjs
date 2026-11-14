import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";

const require = createRequire(import.meta.url);
const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
await mkdir("performance-results/payments", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await context.addInitScript(() => {
      sessionStorage.setItem("vizha-nav-location-asked", "1");
      sessionStorage.setItem(
        "vizha-checkout-contact-v1",
        JSON.stringify({
          name: "Test Guest",
          email: "test@example.com",
          phone: "9123456789",
          country: "IN",
          state: "Tamil Nadu",
          payment: "netbanking",
        }),
      );
      localStorage.setItem(
        "vizha-cart-v1:payment-ui-test",
        JSON.stringify({
          version: 1,
          id: "payment-ui-test",
          design: 1,
          language: "en",
          basicLanguage: "en",
          origin: "basic",
          basic: {},
          updatedAt: 1,
        }),
      );
      window.Razorpay = class {
        constructor(options) {
          this.options = options;
          window.testCheckout = this;
        }
        on(event, callback) {
          this[event] = callback;
        }
        open() {
          window.checkoutOpened = (window.checkoutOpened || 0) + 1;
        }
        close() {
          this.options.modal.ondismiss();
        }
      };
    });
    let paymentStatus = "created";
    let verifyFailure = false;
    let amount = 29382;
    let verified = 0;
    const result = () => ({
      status: paymentStatus,
      orderId: "order_browser",
      paymentId: "pay_browser",
      mode: "test",
    });
    await page.route("**/api/payments/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      let body;
      let status = 200;
      if (path.endsWith("/config/")) body = { enabled: true, mode: "test" };
      else if (path.endsWith("/orders/"))
        body = {
          ...result(),
          keyId: "rzp_test_browser",
          amount,
          currency: "INR",
          prefill: {},
        };
      else if (path.endsWith("/verify/")) {
        verified++;
        assert.equal(route.request().postDataJSON().orderId, "order_browser");
        if (verifyFailure) {
          status = 503;
          body = { error: "Confirmation temporarily unavailable." };
        } else {
          paymentStatus = "paid";
          body = result();
        }
      } else body = result();
      await route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    });
    await page.goto(`${base}/cart/`);
    await page.locator("[data-ready=true]").waitFor();
    await page.locator(".cart-review").click();
    await page.locator("#cart-pay").click();
    await page.waitForFunction(() => window.checkoutOpened === 1);
    assert(await page.locator("#cart-pay").isDisabled());
    await page.evaluate(() => window.testCheckout.options.modal.ondismiss());
    assert.match(
      await page.locator("#cart-payment-status").innerText(),
      /Checkout closed/,
    );
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "cart-pay",
    );
    await page.locator("#cart-pay").click();
    await page.waitForFunction(() => window.checkoutOpened === 2);
    await page.evaluate(() => window.testCheckout["payment.failed"]());
    assert.match(
      await page.locator("#cart-payment-status").innerText(),
      /attempt failed/,
    );
    await page.evaluate(() =>
      window.testCheckout.options.handler({
        razorpay_order_id: "order_browser",
        razorpay_payment_id: "pay_browser",
        razorpay_signature: "browser-fixture",
      }),
    );
    assert.equal(verified, 1);
    assert.match(
      await page.locator("#cart-payment-status").innerText(),
      /Test payment confirmed/,
    );
    assert(await page.locator("#cart-pay").isDisabled());
    assert.equal(await page.locator("[data-cart-item]").count(), 1);
    await page.reload();
    await page.waitForFunction(() =>
      document
        .querySelector("#cart-payment-status")
        ?.textContent.includes("Test payment confirmed"),
    );
    assert(await page.locator("#cart-check-payment").isVisible());
    assert.equal(await page.evaluate(() => window.checkoutOpened || 0), 0);
    // A failure in callback verification must never display false success.
    paymentStatus = "created";
    verifyFailure = true;
    await page.locator(".cart-review").click();
    await page.locator("#cart-pay").click();
    await page.waitForFunction(() => window.checkoutOpened === 1);
    await page.evaluate(() =>
      window.testCheckout.options.handler({
        razorpay_order_id: "order_browser",
        razorpay_payment_id: "pay_browser",
        razorpay_signature: "browser-fixture",
      }),
    );
    assert.match(
      await page.locator("#cart-payment-status").innerText(),
      /do not pay again/,
    );
    paymentStatus = "paid";
    await page.locator("#cart-check-payment").click();
    await page.waitForFunction(() =>
      document
        .querySelector("#cart-payment-status")
        ?.textContent.includes("Test payment confirmed"),
    );
    // A changed server price requires a new deliberate Pay click.
    paymentStatus = "created";
    amount = 30000;
    await page.locator(".cart-review").click();
    await page.locator("#cart-pay").click();
    await page.waitForFunction(() =>
      document
        .querySelector("#cart-payment-status")
        ?.textContent.includes("total has changed"),
    );
    assert.equal(await page.evaluate(() => window.checkoutOpened), 1);
    assert.match(await page.locator("#cart-pay").innerText(), /300.00/);
    assert(await page.locator("#cart-pay").isEnabled());
    await page.addScriptTag({ path: require.resolve("axe-core/axe.min.js") });
    const violations = await page.evaluate(async () =>
      (
        await window.axe.run(document.querySelector(".cart-summary"), {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        })
      ).violations.map((v) => ({
        id: v.id,
        targets: v.nodes.map((n) => n.target),
      })),
    );
    assert.deepEqual(violations, []);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    await page.screenshot({
      path: `performance-results/payments/cart-${width}.png`,
      fullPage: true,
    });
    console.log(
      `PASS ${width}px: cancel/failure/retry, verified success, reload recovery, verification outage, changed price, accessibility and overflow`,
    );
    await context.close();
  }
} finally {
  await browser.close();
}
