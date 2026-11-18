import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { trustedRenderAsset } from "../../src/server/delivery/render-assets.js";
import { validSignature } from "../../src/server/payments/razorpay.js";
import {
  decodeJSONBody,
  RequestBodyError,
} from "../../src/server/request-body.js";
import { requestSchemas } from "../../src/server/api/contracts.js";
import { matchesSupabaseProject } from "../../src/server/database/project-url.js";

function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };
}

test("renderer egress rejects foreign/private origins, credentials, redirects and encoded traversal candidates", () => {
  const ref = "abcdefghijklmnopqrst";
  const path =
    "/storage/v1/object/public/catalogue-assets-public/design/revision/art.webp";
  const good = {
    url: `https://${ref}.supabase.co${path}`,
    mimeType: "image/webp",
    bytes: 123,
    sha256: "a".repeat(64),
  };
  assert(trustedRenderAsset(good, ref));
  for (const url of [
    "http://127.0.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "https://[::1]/",
    "file:///etc/passwd",
    "data:image/png;base64,AA==",
    `https://${ref}.supabase.co.evil.invalid${path}`,
    `https://user:secret@${ref}.supabase.co${path}`,
    `https://${ref}.supabase.co:8443${path}`,
    `https://${ref}.supabase.co${path}?redirect=http://127.0.0.1`,
    `https://${ref}.supabase.co${path}#fragment`,
    `https://${ref}.supabase.co/storage/v1/object/public/catalogue-source-private/source.zip`,
    `https://${ref}.supabase.co${path}/../../../../../auth/v1`,
    `https://${ref}.supabase.co${path.replace("design", "%2e%2e")}`,
  ])
    assert.equal(trustedRenderAsset({ ...good, url }, ref), false, url);
  for (const patch of [
    { bytes: -1 },
    { bytes: 10 * 1024 * 1024 + 1 },
    { bytes: "123" },
    { sha256: "invalid" },
    { mimeType: "text/html" },
  ])
    assert.equal(trustedRenderAsset({ ...good, ...patch }, ref), false);
});

test("seeded byte fuzzing cannot authenticate modified webhook bodies or escape JSON decoding errors", () => {
  const next = random(0x7672026);
  const secret = "fuzz-only-secret";
  const raw = Buffer.from('{"event":"payment.captured","name":"தமிழ்"}');
  const signed = createHmac("sha256", secret).update(raw).digest("hex");
  assert(validSignature(raw, signed, secret));
  for (let n = 0; n < 2000; n++) {
    const changed = Buffer.from(raw);
    changed[next() % changed.length] ^= 1 + (next() % 255);
    assert.equal(validSignature(changed, signed, secret), false);
    const bytes = Buffer.from(
      Array.from({ length: next() % 128 }, () => next() % 256),
    );
    try {
      const decoded = decodeJSONBody(bytes);
      assert.equal(typeof JSON.stringify(decoded), "string");
    } catch (error) {
      assert(error instanceof RequestBodyError);
      assert.equal(error.status, 400);
    }
  }
});

test("seeded request-envelope fuzzing rejects coercions and leaves the input unchanged", () => {
  const next = random(0x90b21);
  const invalid = [null, false, [], {}, "order_safe", 1e100];
  for (let n = 0; n < 2000; n++) {
    const value = {
      orderId: invalid[next() % invalid.length],
      razorpay_signature: invalid[next() % invalid.length],
    };
    if (typeof value.orderId === "string") value.orderId = [value.orderId];
    const before = JSON.stringify(value);
    assert.equal(requestSchemas.paymentStatus.safeParse(value).success, false);
    assert.equal(requestSchemas.paymentVerify.safeParse(value).success, false);
    assert.equal(JSON.stringify(value), before);
  }
});

test("Supabase project matching accepts verified pooler forms and rejects mismatched projects", () => {
  const ref = "abcdefghijklmnopqrst";
  for (const port of [5432, 6543])
    assert(
      matchesSupabaseProject(
        `postgresql://role.${ref}:secret@aws-1-ap-south-1.pooler.supabase.com:${port}/postgres`,
        ref,
      ),
    );
  assert(
    matchesSupabaseProject(
      `postgresql://role:secret@db.${ref}.supabase.co:5432/postgres`,
      ref,
    ),
  );
  for (const value of [
    `postgresql://role.other:secret@aws-1-ap-south-1.pooler.supabase.com:5432/postgres`,
    `postgresql://role.${ref}:secret@pooler.supabase.com.evil.invalid:5432/postgres`,
    `https://db.${ref}.supabase.co/postgres`,
    `postgresql://role.${ref}:secret@aws-1-ap-south-1.pooler.supabase.com:5432/other`,
  ])
    assert.equal(matchesSupabaseProject(value, ref), false);
});
