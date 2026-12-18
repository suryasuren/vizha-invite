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
      ({ width }) => {
        sessionStorage.setItem("vizha-nav-location-asked", "1");
        // Simulate a previous account's checkout in the same tab on desktop.
        if (width === 1440)
          sessionStorage.setItem(
            "vizha-checkout-contact-v1",
            JSON.stringify({
              userId: "another-account",
              name: "Test Guest",
              email: "other@example.com",
              whatsappUpdates: true,
              phone: "9123456789",
              country: "IN",
              state: "Kerala",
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
      { width },
    );
    let paymentStatus = "created";
    let verifyFailure = false;
    let amount = 29382;
    let verified = 0;
    let recoveryOrder = null;
    const receipt = {
      id: "8cfecb6e-ce64-4b8c-8fa9-97d212743184",
      paidAt: "2026-12-18T15:57:00.000Z",
      itemCount: 2,
    };
    const result = () => ({
      status: paymentStatus,
      orderId: "order_browser",
      paymentId: "pay_browser",
      mode: "test",
      ...(paymentStatus === "paid" && { receipt, amount }),
    });
    await page.route("**/api/payments/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      let body;
      let status = 200;
      if (path.endsWith("/config/"))
        body = { enabled: true, mode: "test", pendingOrderId: recoveryOrder };
      else if (path.endsWith("/orders/")) {
        const { details } = route.request().postDataJSON();
        assert.deepEqual(details, {
          name: "Quality Customer",
          email,
          phone: "+919876543210",
          country: "IN",
          state: "Tamil Nadu",
          whatsappUpdates: false,
          invoice: null,
          shipping: null,
        });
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
          prefill: { name: details.name, email, contact: details.phone },
        };
      } else if (path.endsWith("/verify/")) {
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
    const pay = page.locator("#cart-pay");
    const shimmer = () =>
      pay.evaluate(
        (button) => getComputedStyle(button, "::before").animationName,
      );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.equal(await shimmer(), "none");
    await pay.click();
    await page.waitForFunction(() => window.checkoutOpened === 1);
    assert(await pay.isDisabled());
    assert.equal(await pay.locator(".vz-pending-bar").count(), 0);
    assert.equal(await shimmer(), "cart-pay-shimmer");
    const bounds = await pay.boundingBox();
    const label = await pay.locator("#cart-pay-label").boundingBox();
    assert(
      Math.abs(label.x + label.width / 2 - (bounds.x + bounds.width / 2)) < 1,
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await shimmer(), "none");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.evaluate(() => window.testCheckout.options.modal.ondismiss());
    assert.equal(await shimmer(), "none");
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
    assert(await page.locator("#payment-receipt").isHidden());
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
    await page.locator("#payment-receipt").waitFor();
    assert.equal(
      await page.locator("#receipt-order").getAttribute("href"),
      `/account/?order=${receipt.id}#orders`,
    );
    recoveryOrder = "order_browser";
    await page.reload();
    await page.waitForFunction(() =>
      document
        .querySelector("#cart-payment-status")
        ?.textContent.includes("Test payment confirmed"),
    );
    assert(await page.locator("#cart-check-payment").isVisible());
    assert.equal(await page.evaluate(() => window.checkoutOpened || 0), 0);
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
    assert(await page.locator("#payment-receipt").isHidden());
    paymentStatus = "paid";
    await page.route("**/api/cart/", async (route) => {
      const cart = await (await route.fetch()).json();
      await route.fulfill({
        json: { ...cart, revision: cart.revision + 1, items: [] },
      });
    });
    await page.locator("#cart-check-payment").click();
    await page.waitForFunction(() =>
      document
        .querySelector("#cart-payment-status")
        ?.textContent.includes("Test payment confirmed"),
    );
    await page.locator("#cart-layout").waitFor({ state: "hidden" });
    const card = page.locator("#payment-receipt");
    await card.waitFor();
    assert.match(await card.innerText(), /2 invitations/);
    assert.match(await card.innerText(), /No money was charged/);
    assert.equal(
      await card.locator("#receipt-amount dd").innerText(),
      "₹293.82",
    );
    assert.equal(
      await card.locator("a[download]").getAttribute("href"),
      `/downloads/invoices/${receipt.id}/`,
    );
    assert(await page.locator(".cart-page-heading").isHidden());
    assert(await page.locator("#cart-load-state").isHidden());
    await installAxe(page);
    assert.deepEqual(
      await card.evaluate(async (el) =>
        (
          await window.axe.run(el, {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          })
        ).violations.map((v) => v.id),
      ),
      [],
    );
    for (const size of width === 390 ? [320, 390] : [768, 1440]) {
      await page.setViewportSize({ width: size, height: 900 });
      assert(
        await card.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.getBoundingClientRect().right <= innerWidth,
        ),
      );
      await card.screenshot({
        path: `performance-results/payments/receipt-${size}.png`,
      });
    }
    await page.setViewportSize({ width, height: 1000 });
    await page.unroute("**/api/cart/");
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
    assert.equal(await page.locator("#cart-total").innerText(), "₹300.00");
    assert.equal(await page.locator("#cart-subtotal").innerText(), "₹254.24");
    assert.equal(await page.locator("#cart-tax").innerText(), "₹45.76");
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
