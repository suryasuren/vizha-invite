// Offline preview only. Never connects to Resend or sends any emails.
import "./lib/email-env.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { prepareInvitationDelivery } from "../src/server/delivery/prepare.js";
import {
  importedContent,
  importedDocument,
} from "../src/features/personalization/imported-template.js";
import { renderDelivery } from "./lib/render-delivery.mjs";
import { configuredSiteURL } from "../src/server/delivery/config.js";

const catalogue = JSON.parse(
  await readFile("tests/fixtures/catalogue-preview.json", "utf8"),
);
const product = catalogue.products.find(
  (p) => p.template === "invitation-0001",
);
product.templateDocument = JSON.parse(
  await readFile("tests/fixtures/invitation-legacy/template.json", "utf8"),
);
const folder = resolve("performance-results/email-delivery");
await mkdir(folder, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
try {
  const delivery = await prepareInvitationDelivery({
    order: {
      id: "preview-order",
      number: "PREVIEW-0001",
      customer: { name: "Surya", email: "preview@example.com" },
    },
    item: {
      id: "preview-invitation",
      design: product.id,
      origin: "basic",
      basic: importedContent(product),
      document: importedDocument({}, product),
    },
    product,
    siteURL: configuredSiteURL(),
    render: (doc, options) =>
      renderDelivery(browser, doc, {
        ...options,
        offline: true,
        templateDocument: product.templateDocument,
      }),
  });
  for (const image of delivery.message.attachments)
    await writeFile(
      resolve(folder, image.filename),
      Buffer.from(image.content, "base64"),
    );
  await writeFile(resolve(folder, "email.html"), delivery.message.html);
  await writeFile(resolve(folder, "email.txt"), delivery.message.text);
  await writeFile(
    resolve(folder, "manifest.json"),
    JSON.stringify(
      {
        previewOnly: true,
        emails: 1,
        subject: delivery.message.subject,
        pages: delivery.pages,
      },
      null,
      2,
    ),
  );
  const tab = await browser.newPage({ viewport: { width: 800, height: 900 } });
  await tab.goto(pathToFileURL(resolve(folder, "email.html")).href);
  await tab.screenshot({
    path: resolve(folder, "email-desktop.png"),
    fullPage: true,
  });
  await tab.setViewportSize({ width: 375, height: 900 });
  if (
    await tab.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  )
    throw Error("Email preview overflows mobile width.");
  await tab.screenshot({
    path: resolve(folder, "email-mobile.png"),
    fullPage: true,
  });
  console.log(
    `Local preview created: ${folder}/email.html\n${delivery.pages.length} high-resolution PNGs. QR codes verified. No emails sent.`,
  );
} finally {
  await browser.close();
}
