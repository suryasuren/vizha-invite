import "../lib/email-env.mjs";
import { databaseCatalogue } from "../lib/database-catalogue.mjs";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { prepareInvitationDelivery } from "../../src/server/delivery/prepare.js";
import { verifyDeliveryFiles } from "../../src/server/delivery/verify-files.js";
import { createResendSender } from "../../src/server/delivery/resend.js";
import {
  configuredSiteURL,
  deliverySettings,
} from "../../src/server/delivery/config.js";
import {
  reviewTestEnabled,
  validateReviewPayload,
} from "../../src/server/delivery/review-test.js";
import { renderDelivery } from "../lib/render-delivery.mjs";
import { sendPreviewOnce } from "../lib/send-preview-once.mjs";

if (!reviewTestEnabled())
  throw new Error("Local review email testing is disabled.");
const dryRun = process.argv.includes("--dry-run");
const config = deliverySettings();
const send = dryRun
  ? async () => ({ id: "local-dry-run", status: "accepted" })
  : createResendSender();
let input = "";
for await (const chunk of process.stdin) {
  input += chunk;
  if (Buffer.byteLength(input) > 12 * 1024 * 1024)
    throw new Error("Payload too large.");
}
const payload = validateReviewPayload(JSON.parse(input));
const catalogue = await databaseCatalogue(
  payload.items.map((item) => item.design),
);
let browser;
process.once("SIGTERM", async () => {
  await browser?.close().catch(() => {});
  process.exit(1);
});
const results = [];
try {
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  for (const item of payload.items) {
    try {
      const product = catalogue.products.find(
        (p) => p.id === item.design && p.format === "digital",
      );
      if (!product) throw new Error("Unavailable invitation.");
      const delivery = await prepareInvitationDelivery({
        order: {
          id: "cart-review-test",
          number: `TEST-${item.id}`,
          customer: { name: payload.customerName, email: config.testEmail },
        },
        item,
        product,
        siteURL: configuredSiteURL(),
        render: (doc, options) =>
          renderDelivery(browser, doc, {
            ...options,
            templateDocument: product.templateDocument,
          }),
      });
      verifyDeliveryFiles("digital-e-invitation", delivery.message, item.id);
      delivery.message.subject = `[Test invitation] ${delivery.message.subject}`;
      const result = dryRun
        ? await send(delivery.message, delivery.key)
        : await sendPreviewOnce({
            message: delivery.message,
            folder: resolve("performance-results/cart-review-email"),
            send,
            returnExisting: true,
          });
      results.push({
        itemId: item.id,
        status: result.status,
        pages: delivery.pages.length,
      });
    } catch {
      results.push({ itemId: item.id, status: "failed" });
    }
  }
} finally {
  await browser?.close();
}
process.stdout.write(
  JSON.stringify({ results, recipient: config.testEmail, dryRun }),
);
