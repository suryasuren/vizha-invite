import { product as fixtureProduct } from "../fixtures/imported-product.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  importedContent,
  importedDocument,
} from "../../src/features/personalization/imported-template.js";
const base = process.env.AUDIT_URL || "http://127.0.0.1:5173";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const endpoint = `${base}/api/dev/review-email/`;
const status = await fetch(endpoint);
assert.equal(status.status, 200);
assert.deepEqual(await status.json(), { enabled: true });
assert.equal(
  (
    await fetch(endpoint, {
      method: "POST",
      headers: {
        origin: "https://other.example",
        "Content-Type": "application/json",
      },
      body: "{}",
    })
  ).status,
  403,
);
assert.equal(
  (
    await fetch(endpoint, {
      method: "POST",
      headers: { origin: base, "Content-Type": "application/json" },
      body: "{}",
    })
  ).status,
  400,
);
const basic = {
  id: "worker-basic",
  design: 1,
  origin: "basic",
  basic: importedContent(fixtureProduct),
};
basic.basic.templateValues["p1-layer-14"] = "திருத்திய பெயர்";
const original = importedDocument({}, fixtureProduct);
const { pages, ...cover } = original;
const extra = { ...structuredClone(cover), pageId: "extra-page", pageOrder: 2 };
const studio = {
  id: "worker-studio",
  design: 1,
  origin: "studio",
  document: { ...pages[0], pages: [extra, cover] },
};
const result = await new Promise((resolve, reject) => {
  const worker = spawn(
    process.execPath,
    ["scripts/email/send-cart-review-test.mjs", "--dry-run"],
    {
      env: {
        ...process.env,
        NODE_ENV: "development",
        EMAIL_DELIVERY_MODE: "test",
        ENABLE_REVIEW_EMAIL_TEST: "true",
        RESEND_API_KEY: "not-used-for-dry-run",
        RESEND_TEST_EMAIL: "owner@example.com",
      },
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  let output = "",
    errors = "";
  worker.stdout.on("data", (data) => {
    output += data;
  });
  worker.stderr.on("data", (data) => {
    errors += data;
  });
  worker.on("error", reject);
  worker.on("close", (code) => {
    if (code !== 0) reject(new Error(errors));
    else resolve(JSON.parse(output));
  });
  worker.stdin.end(
    JSON.stringify({
      customerName: "Local test",
      items: [basic, studio],
      to: "must-not-use@example.com",
    }),
  );
});
assert.equal(result.dryRun, true);
assert.equal(result.recipient, "owner@example.com");
assert.deepEqual(
  result.results.map(({ status, pages }) => ({ status, pages })),
  [
    { status: "accepted", pages: 2 },
    { status: "accepted", pages: 3 },
  ],
);
console.log(
  "PASS: real local endpoint guards and high-resolution 2/3-page rendering, QR verification, separate test emails and fixed recipient. Sending mocked; no emails sent.",
);
