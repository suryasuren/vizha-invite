import test from "node:test";
import assert from "node:assert/strict";
import { contentSecurityPolicy } from "../../src/server/content-security.js";
const nonce = Buffer.alloc(16, 1).toString("base64");
test("script policy requires per-request trust while retaining artwork and payment sources", () => {
  const policy = contentSecurityPolicy({
    nonce,
    storageProject: "a".repeat(20),
  });
  const script = policy
    .split("; ")
    .find((part) => part.startsWith("script-src"));
  assert(script.includes(`'nonce-${nonce}'`));
  assert(script.includes("'strict-dynamic'"));
  assert(!script.includes("unsafe-inline"));
  assert(!script.includes("unsafe-eval"));
  assert(policy.includes("https://aaaaaaaaaaaaaaaaaaaa.supabase.co"));
  assert(
    policy.includes("frame-src https://*.razorpay.com https://*.razorpay.in"),
  );
  assert(policy.includes("frame-ancestors 'none'"));
  assert(policy.includes("object-src 'none'"));
  assert(
    contentSecurityPolicy({ nonce, development: true }).includes(
      "'unsafe-eval'",
    ),
  );
  assert(contentSecurityPolicy().includes("script-src 'none'"));
});
test("policy cannot interpolate untrusted origins or malformed nonce directives", () => {
  for (const invalid of [
    "",
    "'unsafe-inline'",
    "a; default-src *",
    nonce + "\n",
  ])
    assert.throws(() => contentSecurityPolicy({ nonce: invalid }));
  const policy = contentSecurityPolicy({
    nonce,
    storageProject: "example.com; script-src *",
  });
  assert(!policy.includes("example.com"));
  assert(!policy.includes("script-src *"));
});
