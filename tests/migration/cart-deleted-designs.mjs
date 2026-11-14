import { product as fixtureProduct } from "../fixtures/imported-product.mjs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { importedContent } from "../../src/features/personalization/imported-template.js";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5173";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const current = {
  version: 1,
  id: "current-invitation",
  design: 1,
  language: "ta",
  basicLanguage: "ta",
  origin: "basic",
  updatedAt: 2,
  basic: importedContent(fixtureProduct),
};
const old = {
  ...current,
  id: "deleted-invitation",
  design: 1101,
  updatedAt: 1,
};
try {
  await page.goto(`${base}/cart/`);
  await page.locator('[data-ready="true"]').waitFor();
  await page.evaluate(
    ({ current, old }) => {
      localStorage.setItem(
        "vizha-cart-v1:" + current.id,
        JSON.stringify(current),
      );
      localStorage.setItem("vizha-cart-v1:" + old.id, JSON.stringify(old));
      localStorage.setItem(
        "vizha-personalization-v1:" + current.id,
        JSON.stringify(current),
      );
    },
    { current, old },
  );
  await page.reload();
  await page.locator('[data-ready="true"]').waitFor();
  assert.equal(await page.locator("[data-cart-item]").count(), 1);
  assert.equal(
    await page.locator("#cart-item-count").textContent(),
    "1 design",
  );
  assert.equal(await page.locator("#cart-subtotal").textContent(), "₹249.00");
  assert.equal(await page.locator("#cart-total").textContent(), "₹293.82");
  assert(await page.locator(".cart-review").isEnabled());
  assert(
    !(await page.getByText("Design unavailable", { exact: true }).count()),
  );
  assert.equal(
    await page.evaluate(() =>
      localStorage.getItem("vizha-cart-v1:deleted-invitation"),
    ),
    null,
  );
  assert.deepEqual(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("vizha-cart-v1:current-invitation")),
    ),
    current,
  );
  assert.deepEqual(
    await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("vizha-personalization-v1:current-invitation"),
      ),
    ),
    current,
  );
  await page.reload();
  await page.locator('[data-ready="true"]').waitFor();
  assert.equal(await page.locator("[data-cart-item]").count(), 1);
  // A cart containing only a deleted design becomes the normal empty state.
  await page.evaluate((old) => {
    localStorage.removeItem("vizha-cart-v1:current-invitation");
    localStorage.setItem("vizha-cart-v1:" + old.id, JSON.stringify(old));
  }, old);
  await page.reload();
  await page.locator('[data-ready="true"]').waitFor();
  assert(await page.locator(".cart-empty").isVisible());
  assert(await page.locator("#cart-layout").isHidden());
  assert.equal(await page.locator("[data-cart-item]").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: removed deleted designs, preserved current invitation and draft, restored totals/review, persistent cleanup and empty-cart handling.",
  );
} finally {
  await browser.close();
}
