import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  configurationReport,
  deliverySettings,
  configuredSiteURL,
  mailbox,
} from "../../src/server/delivery/config.js";
import { sendPreviewOnce } from "../../scripts/lib/send-preview-once.mjs";

const configured = {
  RESEND_API_KEY: "re_example_secret",
  RESEND_TEST_EMAIL: "owner@example.com",
  SITE_URL: "https://vizhainvite.netlify.app",
};

test("test defaults need no domain and the readiness report never reveals credentials", () => {
  const report = configurationReport(configured);
  assert.equal(report.mode, "test");
  assert.deepEqual(report.errors, []);
  assert(!JSON.stringify(report).includes(configured.RESEND_API_KEY));
  assert(!JSON.stringify(report).includes(configured.RESEND_TEST_EMAIL));
  assert(
    configurationReport({}).errors.some((e) => e.includes("RESEND_API_KEY")),
  );
  assert(
    configurationReport({}).errors.some((e) => e.includes("RESEND_TEST_EMAIL")),
  );
  assert.equal(
    configuredSiteURL(configured),
    "https://vizhainvite.netlify.app",
  );
});

test("configuration rejects header injection, invalid modes, public secrets and placeholder origins", () => {
  for (const address of [
    "person@example.com\r\nBcc:other@example.com",
    "two@example.com,other@example.com",
    "not-an-email",
    "",
    undefined,
  ])
    assert.equal(mailbox(address), null);
  assert.equal(
    mailbox("Vizha Invites <Owner@Example.com>"),
    "owner@example.com",
  );
  assert(
    deliverySettings({ ...configured, EMAIL_DELIVERY_MODE: "unexpected" })
      .errors.length,
  );
  assert(
    deliverySettings({ ...configured, RESEND_REPLY_TO: "bad-address" }).errors
      .length,
  );
  assert(
    deliverySettings({ ...configured, NEXT_PUBLIC_RESEND_API_KEY: "secret" })
      .errors.length,
  );
  assert(
    deliverySettings({
      ...configured,
      EMAIL_DELIVERY_MODE: "live",
      RESEND_FROM: "Vizha <onboarding@resend.dev>",
    }).errors.length,
  );
  for (const SITE_URL of [
    "http://example.com",
    "https://name:password@example.com",
    "https://your-domain.example",
  ])
    assert.throws(() => configuredSiteURL({ SITE_URL }));
});

test("parallel test sends claim a durable receipt exactly once; old previews stay protected", async () => {
  const folder = await mkdtemp(join(tmpdir(), "vizha-email-receipt-"));
  try {
    let calls = 0;
    const send = async () => {
      calls++;
      return { id: "test-provider-id", status: "accepted" };
    };
    const message = {
      to: "owner@example.com",
      subject: "Preview A",
      html: "Sample",
    };
    const results = await Promise.allSettled([
      sendPreviewOnce({ message, folder, send }),
      sendPreviewOnce({ message, folder, send }),
    ]);
    assert.equal(calls, 1);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    await sendPreviewOnce({
      message: { ...message, subject: "Preview B" },
      folder,
      send,
    });
    await assert.rejects(
      sendPreviewOnce({ message, folder, send }),
      /already submitted/,
    );
    assert.equal(calls, 2);
    const receipts = join(folder, "test-receipts");
    for (const filename of await readdir(receipts)) {
      const content = await readFile(join(receipts, filename), "utf8");
      assert(!content.includes("owner@example.com"));
      assert.equal((await stat(join(receipts, filename))).mode & 0o777, 0o600);
      assert.equal(JSON.parse(content).status, "accepted");
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("an ambiguous network failure leaves a pending receipt and prevents a second send", async () => {
  const folder = await mkdtemp(join(tmpdir(), "vizha-email-uncertain-"));
  try {
    const message = { to: "owner@example.com", subject: "Preview" };
    let calls = 0;
    const send = async () => {
      calls++;
      throw new Error("Request timed out");
    };
    await assert.rejects(
      sendPreviewOnce({ message, folder, send }),
      /timed out/,
    );
    await assert.rejects(
      sendPreviewOnce({ message, folder, send }),
      /already submitted/,
    );
    assert.equal(calls, 1);
    const receipts = join(folder, "test-receipts");
    const [filename] = await readdir(receipts);
    assert.equal(
      JSON.parse(await readFile(join(receipts, filename), "utf8")).status,
      "pending",
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
