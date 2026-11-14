import { product as fixtureProduct } from "../fixtures/imported-product.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { importedContent } from "../../src/features/personalization/imported-template.js";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5173";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
});
const page = await context.newPage();
let posts = 0,
  finish;
const received = [];
const item = {
  version: 1,
  id: "review-email-fixture",
  design: 1,
  language: "ta",
  basicLanguage: "ta",
  origin: "basic",
  basic: importedContent(fixtureProduct),
  updatedAt: 1,
};
item.basic.templateValues["p1-layer-14"] = "திருத்திய பெயர்";
await context.addInitScript(
  ({ item }) => {
    localStorage.setItem("vizha-cart-v1:" + item.id, JSON.stringify(item));
    sessionStorage.setItem("vizha-nav-location-asked", "1");
  },
  { item },
);
// All send requests are intercepted: this test never sends email.
// Exercise the legacy local email preview only when payment checkout is disabled.
await context.route("**/api/payments/config/", (route) =>
  route.fulfill({ json: { enabled: false } }),
);
await context.route("**/api/dev/review-email/**", async (route) => {
  if (route.request().method() === "GET")
    return route.fulfill({ json: { enabled: true } });
  posts++;
  received.push(route.request().postDataJSON());
  await new Promise((resolve) => {
    finish = resolve;
  });
  await route.fulfill({
    json: {
      recipient: "owner@example.com",
      results: [{ itemId: item.id, status: "accepted", pages: 2 }],
    },
  });
});
try {
  await page.goto(`${base}/cart/`);
  await page.locator('[data-ready="true"]').waitFor();
  await page.locator(".cart-review").click();
  assert(await page.locator("#cart-details-dialog").isVisible());
  assert.equal(posts, 0);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.evaluate(() =>
    sessionStorage.setItem(
      "vizha-checkout-contact-v1",
      JSON.stringify({
        name: "Email test",
        email: "different@example.com",
        phone: "+919876543210",
        country: "IN",
        state: "Tamil Nadu",
        whatsappUpdates: false,
        invoiceRequested: false,
        payment: "upi",
        detailsSaved: true,
      }),
    ),
  );
  await page.reload();
  await page.locator('[data-ready="true"]').waitFor();
  await page.locator(".cart-review").click();
  await page.waitForFunction(
    () =>
      document.querySelector(".cart-review")?.getAttribute("aria-busy") ===
      "true",
  );
  await page.waitForTimeout(500);
  assert.equal(posts, 1);
  assert(await page.locator(".cart-review").isDisabled());
  assert(await page.locator(".cart-review .cart-save-spinner").isVisible());
  assert(await page.locator("#cart-reviewed").isVisible());
  assert.equal(received[0].customerName, "Email test");
  assert.equal(
    received[0].items[0].basic.templateValues["p1-layer-14"],
    "திருத்திய பெயர்",
  );
  assert(!("to" in received[0]));
  finish();
  await page
    .getByText(/1 test email accepted for owner@example.com/)
    .first()
    .waitFor();
  assert(await page.locator(".cart-review").isEnabled());
  assert.match(await page.locator(".cart-review").innerText(), /^Review order/);
  await page.waitForTimeout(5200);
  assert.equal(await page.locator(".app-notification").count(), 0);
  assert.equal(await page.locator("[data-cart-item]").count(), 1);
  assert.equal(await page.locator("#cart-total").innerText(), "₹293.82");
  console.log(
    "PASS: existing review preserved, validation, edited cart payload, loading, one request, toast expiry and cart preservation. No email sent.",
  );
} finally {
  finish?.();
  await browser.close();
}
