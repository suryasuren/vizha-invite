import "../lib/email-env.mjs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { verifyDeliveryFiles } from "../../src/server/delivery/verify-files.js";
import { createResendSender } from "../../src/server/delivery/resend.js";
import { attachmentBudget } from "../../src/server/delivery/config.js";
import { sendPreviewOnce } from "../lib/send-preview-once.mjs";

if (!process.argv.includes("--send")) {
  console.log(
    "No email sent. Generate a preview with npm run email:preview, inspect it, then run this script with --send to send to RESEND_TEST_EMAIL only.",
  );
  process.exit(0);
}
if ((process.env.EMAIL_DELIVERY_MODE || "test") !== "test")
  throw Error("This command only supports test mode.");
const send = createResendSender(process.env);
const folder = resolve("performance-results/email-delivery");
const manifest = JSON.parse(
  await readFile(resolve(folder, "manifest.json"), "utf8"),
);
if (
  !manifest.previewOnly ||
  manifest.format !== "digital-e-invitation" ||
  !manifest.pages?.length ||
  !/^[a-z0-9-]+\.pdf$/.test(manifest.pdfFilename || "")
)
  throw Error("This command requires the sample preview manifest.");
const message = {
  to: process.env.RESEND_TEST_EMAIL,
  subject: `[Preview] ${manifest.subject}`,
  html: await readFile(resolve(folder, "email.html"), "utf8"),
  text: await readFile(resolve(folder, "email.txt"), "utf8"),
  attachments: await Promise.all(
    [...manifest.pages, { filename: manifest.pdfFilename }].map(
      async ({ filename }, i) => {
        const pdf = i === manifest.pages.length;
        if (!pdf && !/^[a-z0-9-]+\.jpg$/.test(filename))
          throw Error("Invalid attachment filename.");
        return {
          filename,
          content_type: pdf ? "application/pdf" : "image/jpeg",
          content: (await readFile(resolve(folder, filename))).toString(
            "base64",
          ),
        };
      },
    ),
  ),
};
if (
  message.attachments.reduce((n, a) => n + a.content.length, 0) >
  attachmentBudget
)
  throw Error("Preview attachments exceed the email size budget.");
verifyDeliveryFiles(manifest.format, message, null);
const result = await sendPreviewOnce({ message, folder, send });
console.log(
  `Resend accepted the preview: ${result.id}. Check your own inbox and Resend delivery status.`,
);
