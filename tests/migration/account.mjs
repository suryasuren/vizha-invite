import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { authenticateTestContext } from "../helpers/test-auth.ts";
import { backendConfig } from "../../src/server/environment.ts";
import { createPool, transaction } from "../../src/server/database/pool.ts";
import {
  invoiceNumber,
  invoiceOrder,
  invoicePDF,
} from "../../src/server/commerce/invoice.ts";
import { recordFinancials } from "../../src/server/commerce/financials.ts";

const base = process.env.AUDIT_URL;
assert(base && new URL(base).hostname === "127.0.0.1");
assert.equal(process.env.VIZHA_BACKEND_TEST, "true");
const directory = "performance-results/account";
await mkdir(directory, { recursive: true });
function assertSinglePage(pdf) {
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  const contents = pdf.toString("latin1");
  assert.equal(contents.match(/\/Type\s*\/Page\b/g)?.length, 1);
  assert.match(contents, /\/Subtype\s*\/Image\b/);
  assert.match(contents, /Capriola-Regular/);
  assert.match(contents, /BricolageGrotesque-ExtraBold/);
  assert(contents.includes("https://vizhainvites.com/help/"));
  assert(!contents.includes("mailto:"));
}
const invoiceFixture = {
  id: "353a17b4-3b4e-4717-87ba-b6ddb2831bf6",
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
};
// Lock the published numbering format for re-downloads of older orders.
assert.equal(
  invoiceNumber(invoiceFixture.id),
  "INV-35FWN-CG1B0-STE6R-BSVK9-NW4XI",
);
assert.notEqual(
  invoiceNumber(invoiceFixture.id),
  invoiceNumber("353a17b4-3b4e-4717-87ba-b6ddb2831bf7"),
);
const multilingual = await invoicePDF(invoiceFixture);
assertSinglePage(multilingual);
await writeFile(`${directory}/invoice-languages.pdf`, multilingual);
const detailed = await invoicePDF({
  ...invoiceFixture,
  items: invoiceFixture.items.map((item) => ({
    ...item,
    tax: 893,
    discount: 20,
    amount: 5853,
  })),
  discount: 100,
  tax: 4465,
  amount: 29265,
  status: "refunded",
  billing: {
    name: "Ananya Raman ".repeat(7),
    email: "a".repeat(60) + "@example.invalid",
    phone: "+919876543210",
    state: "Tamil Nadu",
    invoice: {
      company: "Example Events ".repeat(10),
      gstin: "33AAAAA1234A1Z5",
      billingAddress:
        "Lotus Building, Second Street, Chennai, Tamil Nadu. ".repeat(9),
    },
  },
  payments: Array.from({ length: 8 }, (_, i) => ({
    paymentId: `pay_fixture${i}`,
    method: "upi",
    refundedAmount: i === 7 ? 29265 : 0,
  })),
});
assertSinglePage(detailed);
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
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/account/`);
  await page.locator("#recent-order .recent-empty").waitFor();
  assert.match(
    await page.locator("#recent-order").innerText(),
    /No orders yet/,
  );
  const records = [];
  for (const [status, name, age] of [
    ["pending", "VI-01-0001", 1],
    ["paid", "VI-01-0001", 0],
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
    if (status === "paid") {
      await transaction(pool, (client) => recordFinancials(client, order.id));
      await pool.query(
        "INSERT INTO payments(order_id,provider_payment_id,amount,currency,method,status) VALUES($1,$2,29382,'INR','card','captured')",
        [order.id, `pay_${randomUUID().replaceAll("-", "")}`],
      );
      const saved = await invoiceOrder(pool, userId, order.id);
      assert.equal(saved.items[0].tax, 4482);
      assert.equal(saved.items[0].amount, 29382);
    }
    records.unshift({ ...order, status });
    if (status === "pending") {
      await page.reload();
      await page.locator("#recent-order .recent-view").waitFor();
      assert.equal(
        await page.locator(".recent-info h3").innerText(),
        providerId,
      );
      assert.match(await page.locator(".recent-info").innerText(), /Pending/);
      assert.equal(await page.locator("#recent-order [download]").count(), 0);
    }
  }
  await page.reload();
  await page.locator("[data-ready=true]").waitFor();
  const dashboard = async () => {
    if (await page.locator('[data-view="profile"]').isVisible())
      await page.locator('[data-view="profile"]').click();
    await page.locator("#panel-profile").waitFor();
  };
  assert.equal(await page.locator("[data-view]").count(), 3);
  await page.locator("#recent-order .recent-view").waitFor();
  assert.equal(await page.locator(".vz-header .saved-trigger").count(), 1);
  assert.equal(
    await page.locator(".vz-footer [data-account-logout]").count(),
    1,
  );
  assert.equal(await page.locator("[data-first-name]").textContent(), "Ananya");
  assert.equal(
    await page.locator(".recent-download").getAttribute("href"),
    `/downloads/invoices/${records[0].id}/`,
  );
  await page.locator(".recent-view").click();
  await page.locator("#panel-orders details[open]").waitFor();
  await dashboard();
  assert.equal(await page.locator("#profile-name").inputValue(), profile.name);
  await page.screenshot({
    path: `${directory}/profile-desktop.png`,
    fullPage: true,
  });
  await page.locator("#profile-edit").click();
  await page.screenshot({ path: `${directory}/edit-desktop.png` });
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
  await page.locator("#profile-edit").click();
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
  await page.locator("#profile-edit").click();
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
  await page.waitForFunction(
    () =>
      document.querySelector("#account-orders .order-art img")?.naturalWidth >
      0,
  );
  assert.equal(
    await page.locator(".account-order-card a[download]").count(),
    1,
  );
  const downloadEvent = page.waitForEvent("download");
  await page.locator(".account-order-card a[download]").click();
  const download = await downloadEvent;
  const number = invoiceNumber(records[0].id);
  assert.match(number, /^INV-[0-9A-Z]{5}(-[0-9A-Z]{5}){4}$/);
  assert.equal(download.suggestedFilename(), `Vizha-${number}.pdf`);
  assert.equal(await page.locator("#account-orders details[open]").count(), 0);
  assert.equal(await download.failure(), null);
  await download.saveAs(`${directory}/invoice.pdf`);
  const invoice = await context.request.get(
    `${base}/downloads/invoices/${records[0].id}/`,
  );
  assert.equal(invoice.status(), 200);
  assert.equal(invoice.headers()["content-type"], "application/pdf");
  assert.match(invoice.headers()["cache-control"], /no-store/);
  assertSinglePage(await invoice.body());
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
  // Simulate recovery for the persisted fixture, leaving invoice access and history real.
  const history = await (
    await context.request.get(`${base}/api/orders/`)
  ).json();
  const paidOrder = history.orders.find((order) => order.id === records[0].id);
  await page.route("**/api/payments/config/", (route) =>
    route.fulfill({
      json: { enabled: true, mode: "test", pendingOrderId: paidOrder.orderId },
    }),
  );
  await page.route("**/api/payments/status/", (route) =>
    route.fulfill({
      json: {
        mode: "test",
        status: paidOrder.status,
        orderId: paidOrder.orderId,
        paymentId: paidOrder.payments[0].paymentId,
        amount: paidOrder.amount,
        receipt: {
          id: paidOrder.id,
          paidAt: paidOrder.paidAt,
          itemCount: paidOrder.items.length,
        },
      },
    }),
  );
  await page.goto(`${base}/cart/`);
  await page.locator("#receipt-download").waitFor();
  assert.equal(
    await page.locator("#receipt-reference").innerText(),
    paidOrder.orderId,
  );
  const receiptDownload = page.waitForEvent("download");
  await page.locator("#receipt-download").click();
  const pdf = await receiptDownload;
  assert.equal(await pdf.failure(), null);
  assert.equal(pdf.url(), invoice.url());
  assert.equal(pdf.suggestedFilename(), download.suggestedFilename());
  await page.locator("#receipt-order").click();
  await page.locator("#account-orders details[open]").waitFor();
  assert(
    (await page.locator("#account-orders details[open]").innerText()).includes(
      paidOrder.orderId,
    ),
  );
  await page.goto(`${base}/account/#orders`);
  await page.locator(".account-order-card").first().waitFor();
  await page.locator(".saved-trigger").click();
  await page.locator(".shortlist-empty").waitFor();
  assert.equal(await page.locator("#saved-collection").isVisible(), false);
  assert.equal(
    await page.locator(".shortlist-empty a").getAttribute("href"),
    "/e-invitations/",
  );
  await page.screenshot({
    path: `${directory}/saved-empty-desktop.png`,
    fullPage: true,
  });
  const originalViewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 850 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    "Empty favourites overflow on a narrow phone",
  );
  await page.screenshot({
    path: `${directory}/saved-empty-mobile.png`,
    fullPage: true,
  });
  await page.setViewportSize(originalViewport);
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
  assert.equal(await page.locator(".shortlist-empty").isVisible(), false);
  assert.equal(await page.locator("#saved-summary").innerText(), "1 favourite");
  assert.equal(
    await page.locator(".saved-actions a").getAttribute("href"),
    "/?design=1#collection",
  );
  await page.screenshot({
    path: `${directory}/saved-desktop.png`,
    fullPage: true,
  });
  for (const width of [1920, 1440, 1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const view of ["profile", "orders", "saved"]) {
      await dashboard();
      if (view !== "profile") await page.locator(`[data-view=${view}]`).click();
      await page.waitForTimeout(250);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        `${view} overflow at ${width}`,
      );
      if (view === "orders") {
        const paid = page.locator(".account-order-card").first();
        const summary = paid.locator("summary");
        assert.equal(
          await summary.locator(".order-status").innerText(),
          "Paid",
        );
        assert.match(await summary.innerText(), /No money charged/);
        assert(
          (await summary.boundingBox()).height <= (width <= 660 ? 175 : 130),
        );
        await summary.focus();
        await page.keyboard.press("Enter");
        assert(
          await summary.evaluate(
            (row) => parseFloat(getComputedStyle(row).outlineOffset) < 0,
          ),
        );
        assert.match(await paid.innerText(), /Payment ID\s+pay_/);
        assert.equal(
          await paid.evaluate((card) => card.scrollWidth <= card.clientWidth),
          true,
        );
        if (width === 390 || width === 1280)
          await page.locator("#account-orders").screenshot({
            path: `${directory}/order-details-${width}.png`,
          });
        await page.keyboard.press("Enter");
        await summary.blur();
      }
      await page.screenshot({
        path: `${directory}/${view}-${width}.png`,
        fullPage: true,
      });
    }
  }
  await dashboard();
  await page.locator(".menu-toggle").click();
  await page.locator("#menu-dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#profile-edit").click();
  await page.screenshot({ path: `${directory}/edit-mobile.png` });
  await page.keyboard.press("Escape");
  assert.equal(
    await page
      .locator("#profile-edit")
      .evaluate((el) => el === document.activeElement),
    true,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  for (const view of ["profile", "orders", "saved"]) {
    await dashboard();
    if (view !== "profile") await page.locator(`[data-view=${view}]`).click();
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
  await page.locator(".vz-footer a[href='/account/']").click();
  await page.locator("#panel-profile").waitFor();
  await page.locator(".vz-footer a[href='/account/#saved']").click();
  await page.locator("#panel-saved").waitFor();
  await page.locator("[data-account-logout]").click();
  await page.waitForURL(`${base}/login/`);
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
