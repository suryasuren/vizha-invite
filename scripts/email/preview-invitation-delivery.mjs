import "../lib/email-env.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { prepareInvitationDelivery } from "../../src/server/delivery/prepare.js";
import {
  importedContent,
  importedDocument,
} from "../../src/features/personalization/imported-template.js";
import { renderDelivery } from "../lib/render-delivery.mjs";
import {
  invitationEmail,
  videoInvitationEmail,
} from "../../src/server/delivery/email.js";
import { configuredSiteURL } from "../../src/server/delivery/config.js";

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
  const sample = {
    customerName: "Surya",
    orderNumber: "PREVIEW-0001",
    siteURL: configuredSiteURL(),
  };
  // This is an offline layout sample only. Never derive video details from
  // the digital product or pick up an arbitrary MP4 from the output folder.
  const videoOrder = "PREVIEW-VIDEO-0001";
  const examples = {
    email: delivery.message,
    video: videoInvitationEmail({
      ...sample,
      orderNumber: videoOrder,
      invitationName: "Temple Wedding Special",
      filename: "temple-wedding-special-1080p.mp4",
      bytes: 11996892,
    }),
    download: invitationEmail({
      ...sample,
      invitationName: product.name,
      pages: delivery.pages,
      pdfFilename: delivery.pdfFilename,
      attached: false,
      downloadURL: "https://example.invalid/sample.zip",
      downloadExpiresAt: "2027-02-05T12:30:00Z",
    }),
  };
  const tab = await browser.newPage();
  await tab.context().setOffline(true);
  // Keep the browser preview offline, using the same artwork as the invoice.
  await tab.route("**/_next/image/**", (route) =>
    route.fulfill({
      path: resolve("src/server/commerce/vizha-p7-emblem.png"),
      contentType: "image/png",
    }),
  );
  for (const [key, message] of Object.entries(examples)) {
    const path = resolve(folder, key + ".html");
    await writeFile(path, message.html);
    await writeFile(resolve(folder, key + ".txt"), message.text);
    await tab.goto(pathToFileURL(path).href);
    for (const [view, width] of [
      ["desktop", 800],
      ["mobile", 375],
      ["small", 320],
    ]) {
      await tab.setViewportSize({ width, height: 1200 });
      if (
        await tab.evaluate(
          () =>
            document.documentElement.scrollWidth > innerWidth ||
            document.images.length !== 1 ||
            !document.images[0].naturalWidth,
        )
      )
        throw Error(
          key + " email has a missing logo or overflows at " + width + "px.",
        );
      await tab.locator("body").screenshot({
        path: resolve(folder, key + "-" + view + ".png"),
        animations: "disabled",
      });
    }
    if (
      key === "video" &&
      (message.text.includes(product.name) ||
        message.subject.includes(product.name))
    )
      throw Error("The video example must use a separate video design.");
    const readable = await tab.evaluate(
      (orderNumber) => {
        for (const image of [...document.images]) image.remove();
        return (
          document.body.innerText.includes(orderNumber) &&
          document.querySelector("h1")?.innerText.length &&
          document.querySelector('a[href$="/help/"]')?.innerText ===
            "Get help" &&
          document.documentElement.scrollWidth <= innerWidth
        );
      },
      key === "video" ? videoOrder : sample.orderNumber,
    );
    if (!readable) throw Error(key + " email is missing order details.");
    // Exercise unusually long unbroken design names and references with
    // the logo blocked. This is separate from the saved sample screenshots.
    const fits = await tab.evaluate(() => {
      for (const element of document.querySelectorAll(".intro, .order, h1 + p"))
        element.textContent = "A".repeat(120);
      return document.documentElement.scrollWidth <= innerWidth;
    });
    if (!fits) throw Error(key + " email overflows with long order details.");
  }
  await writeFile(
    resolve(folder, "manifest.json"),
    JSON.stringify(
      {
        previewOnly: true,
        format: "digital-e-invitation",
        emails: 1,
        subject: delivery.message.subject,
        pages: delivery.pages,
        pdfFilename: delivery.pdfFilename,
      },
      null,
      2,
    ),
  );
  console.log(
    `Local previews created: ${folder}/{email,video,download}.html\n${delivery.pages.length} high-resolution JPEGs and one PDF. QR codes verified. No emails sent.`,
  );
} finally {
  await browser.close();
}
