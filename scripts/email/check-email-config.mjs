import "../lib/email-env.mjs";
import { configurationReport } from "../../src/server/delivery/config.js";
const report = configurationReport();
console.log("Invitation email configuration (no email sent)");
for (const key of ["mode", "apiKey", "testRecipient", "sender", "siteURL"])
  console.log(`${key}: ${report[key]}`);
for (const error of report.errors) console.log(`Required: ${error}`);
console.log(
  report.errors.length
    ? "Not ready to send a test email yet."
    : "Local configuration is ready. API key validity and inbox delivery have not been tested.",
);
console.log(
  "Live checkout delivery is not connected. A verified sender domain, order backend and deployed delivery worker remain required.",
);
process.exitCode = report.errors.length ? 1 : 0;
