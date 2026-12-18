import assert from "node:assert/strict";
import { chromium } from "playwright";
import { authenticateTestContext } from "../helpers/test-auth.ts";
import { backendConfig } from "../../src/server/environment.ts";
import { createPool } from "../../src/server/database/pool.ts";
import { commerceHooks } from "../../src/server/commerce/orders.ts";

const base = process.env.AUDIT_URL;
const browser = await chromium.launch({ channel: "chrome" });
const pool = createPool(backendConfig());
try {
  const customer = await browser.newContext();
  const { email } = await authenticateTestContext(customer, base);
  const userId = (
    await pool.query("SELECT id FROM users WHERE email=$1", [email])
  ).rows[0].id;
  const sample = {
    userId,
    orderId: "order_qualityreview",
    receipt: "reviewfixture",
    mode: "test",
    currency: "INR",
    details: { email },
    totals: { subtotal: 24900, tax: 4482, discount: 0, total: 29382 },
    items: [{ id: "fixture", design: 1, name: "Test invitation" }],
  };
  await commerceHooks(pool).onReconciled(sample, {
    status: "paid",
    payment: {
      id: "pay_qualityreview",
      amount: 29382,
      currency: "INR",
      status: "captured",
    },
  });
  const url = base + "/admin/payments/?order=" + sample.orderId;
  const page = await customer.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(url);
  await page.waitForURL("**/admin/login/");
  const admin = await browser.newContext();
  await authenticateTestContext(admin, base, true);
  const staff = await admin.newPage();
  staff.setDefaultTimeout(8000);
  await staff.goto(url);
  await staff.locator('[name="ticket"]').fill("quality-ticket");
  await staff.locator('[name="paise"]').fill("1000");
  await staff.getByRole("button", { name: "Record request" }).click();
  await staff.getByRole("button", { name: "Approve" }).click();
  await staff.getByText(/quality-ticket.*approved/).waitFor();
  const result = await pool.query(
    "SELECT status FROM orders WHERE provider_order_id=$1",
    [sample.orderId],
  );
  assert.equal(result.rows[0].status, "paid");
  await page.goto(base + "/account/#orders");
  await page.locator(".account-order-card summary").first().click();
  await page.getByText("Refund · approved").waitFor();
  console.log(
    "PASS payment reviews: staff-only access, recorded decision, unchanged funds and customer visibility",
  );
} finally {
  await pool.end();
  await browser.close();
}
