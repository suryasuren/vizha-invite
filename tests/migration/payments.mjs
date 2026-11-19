import assert from "node:assert/strict";
import { chromium } from "playwright";
import { responseSchemas } from "../../src/server/api/contracts.js";
import { installAxe } from "../helpers/accessibility.mjs";
import { mkdir } from "node:fs/promises";
import { authenticateTestContext, seedTestCart } from "../helpers/test-auth.ts";

const base = process.env.AUDIT_URL || "http://127.0.0.1:5175";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
await mkdir("performance-results/payments", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({
      viewport: { width, height: 1000 },
    });
    const { email } = await authenticateTestContext(context, base);
    await seedTestCart(context, base);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await context.addInitScript(
      ({ email }) => {
        sessionStorage.setItem("vizha-nav-location-asked", "1");
        sessionStorage.setItem(
          "vizha-checkout-contact-v1",
          JSON.stringify({
            name: "Test Guest",
            email,
            phone: "9123456789",
            country: "IN",
            state: "Tamil Nadu",
            payment: "netbanking",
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
      },
      { email },
    );
    let paymentStatus = "created";
    let verifyFailure = false;
    let amount = 29382;
    let verified = 0;
    let recoveryOrder = null;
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
      if (path.endsWith("/config/"))
        body = { enabled: true, mode: "test", pendingOrderId: recoveryOrder };
      else if (path.endsWith("/orders/"))
        body = {
          ...result(),
          keyId: "rzp_test_browser",
          amount,
          currency: "INR",
          totals: {
            subtotal: Math.round(amount / 1.18),
            discount: 0,
            tax: amount - Math.round(amount / 1.18),
            total: amount,
          },
          prefill: { name: "Test Guest", email, contact: "+919123456789" },
        };
      else if (path.endsWith("/verify/")) {
        verified++;
        assert.equal(route.request().postDataJSON().orderId, "order_browser");
        if (verifyFailure) {
          status = 503;
          body = {
            error: "Confirmation temporarily unavailable.",
            code: "UNAVAILABLE",
          };
        } else {
          paymentStatus = "paid";
          body = result();
        }
      } else body = result();
      const schema =
        status >= 400
          ? "error"
          : path.endsWith("/config/")
            ? "paymentConfig"
            : path.endsWith("/orders/")
              ? "paymentOrder"
              : "paymentStatus";
      assert(
        responseSchemas[schema].safeParse(body).success,
        `Invalid ${schema} fixture`,
      );
      await route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    });
    await page.goto(`${base}/cart/`);
    await page.locator("[data-ready=true]").waitFor();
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
    recoveryOrder = "order_browser";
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
    recoveryOrder = null;
    await page.reload();
    await page.locator("[data-ready=true]").waitFor();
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
    recoveryOrder = null;
    await page.reload();
    await page.locator("[data-ready=true]").waitFor();
    await page.locator("#cart-pay").click();
    await page.waitForFunction(() =>
      document
        .querySelector("#cart-payment-status")
        ?.textContent.includes("total has changed"),
    );
    assert.equal(await page.evaluate(() => window.checkoutOpened || 0), 0);
    assert.match(await page.locator("#cart-pay").innerText(), /300.00/);
    assert(await page.locator("#cart-pay").isEnabled());
    await installAxe(page);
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
