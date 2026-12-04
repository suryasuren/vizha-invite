import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { authenticateTestContext } from "../helpers/test-auth.ts";
import { backendConfig } from "../../src/server/environment.ts";
import { createPool } from "../../src/server/database/pool.ts";
import { invoicePDF } from "../../src/server/commerce/invoice.ts";

const base = process.env.AUDIT_URL;
assert(base && new URL(base).hostname === "127.0.0.1");
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
const directory = "performance-results/account";
await mkdir(directory, { recursive: true });
// Exercise the embedded fonts and pagination, including glyphs that failed with
// WOFF2 subsets. The browser download below separately checks the deployed route.
const multilingual = await invoicePDF({
  id: "font-fixture",
  orderId: "order_font_fixture",
  mode: "test",
  status: "paid",
  currency: "INR",
  subtotal: 24900,
  discount: 0,
  tax: 4482,
  amount: 29382,
  createdAt: new Date(),
  paidAt: null,
  billing: { name: "அனன்யா ராமன்" },
  items: [
    "திருமண அழைப்பிதழ்",
    "विवाह निमंत्रण",
    "వివాహ ఆహ్వానం",
    "ಮದುವೆಯ ಆಹ್ವಾನ",
    "വിവാഹ ക്ഷണക്കത്ത്",
  ].map((name) => ({
    name,
    code: "VI-01-0001",
    quantity: 1,
    unitAmount: 4980,
  })),
  payments: [],
});
assert.equal(multilingual.subarray(0, 5).toString(), "%PDF-");
await writeFile(`${directory}/invoice-languages.pdf`, multilingual);
const pool = createPool(backendConfig());
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
try {
  await authenticateTestContext(context, base);
  const session = await (
    await context.request.get(`${base}/api/session/`)
  ).json();
  const userId = session.user.id;
  await pool.query("UPDATE users SET email=$2 WHERE id=$1", [
    userId,
    `account-${randomUUID()}@example.invalid`,
  ]);
  const profile = {
    name: "Ananya Raman",
    mobile: "+919876543210",
    whatsappMobile: "+919876543210",
    state: "Tamil Nadu",
  };
  const profileResponse = await context.request.post(`${base}/api/profile/`, {
    headers: { Origin: base },
    data: profile,
  });
  assert.equal(profileResponse.status(), 200);
  const records = [];
  for (const [status, name, age] of [
    ["paid", "VI-01-0001", 0],
    ["pending", "VI-01-0001", 1],
  ]) {
    const providerId = `order_${randomUUID().replaceAll("-", "")}`;
    const order = (
      await pool.query(
        `INSERT INTO orders(user_id,provider_order_id,receipt,mode,currency,subtotal,discount,tax,amount,billing_snapshot,status,paid_at,created_at)
      VALUES($1,$2,$2,'test','INR',24900,0,4482,29382,$3::jsonb,$4,CASE WHEN $4='paid' THEN now() ELSE NULL END,now()-$5*interval '1 day') RETURNING id`,
        [
          userId,
          providerId,
          JSON.stringify({
            name: "Ananya Raman",
            email: "ananya@example.invalid",
            phone: profile.mobile,
            state: profile.state,
          }),
          status,
          age,
        ],
      )
    ).rows[0];
    await pool.query(
      "INSERT INTO order_items(order_id,source_item_id,product_id,product_name,snapshot) VALUES($1,$2,1,$3,$4::jsonb)",
      [
        order.id,
        randomUUID(),
        name,
        JSON.stringify({ productCode: name, quantity: 1, unitAmount: 24900 }),
      ],
    );
    if (status === "paid")
      await pool.query(
        "INSERT INTO payments(order_id,provider_payment_id,amount,currency,method,status) VALUES($1,$2,29382,'INR','card','captured')",
        [order.id, `pay_${randomUUID().replaceAll("-", "")}`],
      );
    records.push({ ...order, status });
  }
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/account/`);
  await page.locator("[data-ready=true]").waitFor();
  assert.equal(await page.locator("[data-view]").count(), 3);
  assert.equal(await page.locator("#profile-name").inputValue(), profile.name);
  await page.screenshot({
    path: `${directory}/profile-desktop.png`,
    fullPage: true,
  });
  await page.locator("#profile-name").fill("Ananya Raman Kumar");
  await page.locator("#profile-save").click();
  await page.waitForFunction(() =>
    document.querySelector("#profile-status")?.textContent.includes("updated"),
  );
  await page.reload();
  await page.locator("[data-ready=true]").waitFor();
  assert.equal(
    await page.locator("#profile-name").inputValue(),
    "Ananya Raman Kumar",
  );
  const avatar = await sharp({
    create: { width: 400, height: 400, channels: 3, background: "#a56279" },
  })
    .png()
    .toBuffer();
  await page.locator("#profile-photo").setInputFiles({
    name: "profile.png",
    mimeType: "image/png",
    buffer: avatar,
  });
  await page.waitForFunction(() =>
    document
      .querySelector("#profile-status")
      ?.textContent.includes("Looking good"),
  );
  await page.locator("#profile-save").click();
  await page.waitForFunction(() =>
    document.querySelector("#profile-status")?.textContent.includes("updated"),
  );
  await page.reload();
  await page.locator("[data-ready=true]").waitFor();
  assert.match(
    await page.locator("[data-avatar-image]").first().getAttribute("src"),
    /^data:image\/jpeg;base64,/,
  );
  // Server validates image bytes, ownership and CSRF independently of the browser.
  const badPhoto = await context.request.post(`${base}/api/profile/`, {
    headers: { Origin: base },
    data: { ...profile, photo: "data:image/png;base64,SGVsbG8=" },
  });
  assert.equal(badPhoto.status(), 400);
  const badOrigin = await context.request.post(`${base}/api/profile/`, {
    headers: { Origin: "https://untrusted.invalid" },
    data: profile,
  });
  assert.equal(badOrigin.status(), 403);
  await page.locator("#profile-photo-remove").click();
  await page.locator("#profile-save").click();
  await page.waitForFunction(() =>
    document.querySelector("#profile-status")?.textContent.includes("updated"),
  );
  await page.reload();
  await page.locator("[data-ready=true]").waitFor();
  assert.equal(
    await page.locator("[data-avatar-image]").first().isVisible(),
    false,
  );
  await page.locator("[data-view=orders]").click();
  await page.locator(".account-order-card").first().waitFor();
  assert.equal(await page.locator(".account-order-card").count(), 2);
  assert.equal(
    await page.locator(".account-order-card a[download]").count(),
    1,
  );
  const downloadEvent = page.waitForEvent("download");
  await page.locator(".account-order-card a[download]").click();
  const download = await downloadEvent;
  assert.equal(await download.failure(), null);
  await download.saveAs(`${directory}/invoice.pdf`);
  const invoice = await context.request.get(
    `${base}/downloads/invoices/${records[0].id}/`,
  );
  assert.equal(invoice.status(), 200);
  assert.equal(invoice.headers()["content-type"], "application/pdf");
  assert.match(invoice.headers()["cache-control"], /no-store/);
  assert.equal((await invoice.body()).subarray(0, 5).toString(), "%PDF-");
  assert.equal(
    (
      await context.request.get(`${base}/downloads/invoices/${records[1].id}/`)
    ).status(),
    404,
  );
  assert.equal(
    (
      await context.request.get(`${base}/downloads/invoices/not-an-id/`)
    ).status(),
    404,
  );
  const other = await browser.newContext();
  assert.equal(
    (
      await other.request.get(`${base}/downloads/invoices/${records[0].id}/`)
    ).status(),
    401,
  );
  await authenticateTestContext(other, base);
  assert.equal(
    (
      await other.request.get(`${base}/downloads/invoices/${records[0].id}/`)
    ).status(),
    404,
  );
  await other.close();
  await page.screenshot({
    path: `${directory}/orders-desktop.png`,
    fullPage: true,
  });
  await page.locator("[data-view=saved]").click();
  await page.locator(".shortlist-empty").waitFor();
  await page.screenshot({
    path: `${directory}/saved-empty-desktop.png`,
    fullPage: true,
  });
  await page.evaluate(() => {
    localStorage.setItem("vow-and-bloom-saved-v1", "[1]");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "vow-and-bloom-saved-v1" }),
    );
  });
  await page.locator(".saved-design").waitFor();
  await page.locator("[data-remove]").click();
  await page.locator(".shortlist-empty").waitFor();
  await page.locator("#undo-remove").click();
  await page.locator(".saved-design").waitFor();
  await page.screenshot({
    path: `${directory}/saved-desktop.png`,
    fullPage: true,
  });
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const view of ["profile", "orders", "saved"]) {
      await page.locator(`[data-view=${view}]`).click();
      await page.waitForTimeout(250);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        `${view} overflow at ${width}`,
      );
      await page.screenshot({
        path: `${directory}/${view}-${width}.png`,
        fullPage: true,
      });
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  for (const view of ["profile", "orders", "saved"]) {
    await page.locator(`[data-view=${view}]`).click();
    await page.waitForTimeout(250);
    const violations = await page.evaluate(async () =>
      (
        await axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
        })
      ).violations.map((v) => ({
        id: v.id,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          summary: n.failureSummary,
        })),
      })),
    );
    assert.deepEqual(
      violations,
      [],
      `${view} accessibility: ${JSON.stringify(violations)}`,
    );
  }
  assert.deepEqual(errors, []);
  await writeFile(
    `${directory}/result.json`,
    JSON.stringify(
      {
        status: "PASS",
        checks: [
          "Profile edit and reload",
          "Photo upload, removal and invalid image rejection",
          "CSRF protection",
          "Paid PDF download",
          "Unpaid, signed-out and other-owner invoice denial",
          "Saved designs and undo",
          "Responsive 1440/768/390/320",
          "Accessibility",
        ],
        errors,
      },
      null,
      2,
    ),
  );
  console.log(
    "Account profile, photos, invoices, shortlist and responsive checks PASS.",
  );
} finally {
  await context.close();
  await browser.close();
  await pool.end();
}
