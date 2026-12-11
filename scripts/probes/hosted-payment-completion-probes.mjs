import assert from "node:assert/strict";
import { chromium } from "playwright";
import { responseSchemas } from "../../src/server/api/contracts.js";
import { hostedOrigin } from "./hosted-edge-probes.mjs";

export async function hostedPaymentCompletionProbes({
  origin: expectedOrigin,
  fixture,
  callback,
  ownerStorageState,
  foreignAccount,
}) {
  const origin = hostedOrigin(expectedOrigin).origin;
  assert.equal(fixture.origin, origin);
  assert.match(fixture.orderId, /^order_[A-Za-z0-9]+$/);
  for (const account of [fixture.accounts[0], foreignAccount])
    assert.match(
      account.email,
      /^acceptance-[a-f0-9-]{36}-[ab]@example\.invalid$/,
    );
  assert.notEqual(foreignAccount.email, fixture.accounts[0].email);
  assert.equal(callback.razorpay_order_id, fixture.orderId);
  const report = {
    status: "RUNNING",
    checkedAt: new Date().toISOString(),
    origin,
    scope: "Existing paid test order only; no new orders, charges or messages.",
    checks: [],
  };
  const check = (name, passed) => {
    report.checks.push({ name, status: passed ? "PASS" : "FAIL" });
    assert.ok(passed, name);
  };
  const browser = await chromium.launch({ headless: true });
  try {
    const owner = await browser.newContext({ storageState: ownerStorageState });
    const foreign = await browser.newContext();
    const call = async (context, path, data, status, schema) => {
      const response = await context.request.fetch(origin + path, {
        method: data === undefined ? "GET" : "POST",
        headers: { Origin: origin, "Content-Type": "application/json" },
        ...(data === undefined ? {} : { data }),
        timeout: 20000,
        maxRedirects: 0,
      });
      const body = await response.json();
      check(`${path}: HTTP ${status}`, response.status() === status);
      check(
        `${path}: response contract`,
        responseSchemas[schema].safeParse(body).success,
      );
      check(
        `${path}: private response`,
        /no-store/.test(response.headers()["cache-control"] || ""),
      );
      check(
        `${path}: correlation ID`,
        /^[a-f0-9-]{36}$/.test(response.headers()["x-request-id"] || ""),
      );
      return body;
    };
    const session = await call(
      owner,
      "/api/session/",
      undefined,
      200,
      "session",
    );
    check(
      "Session belongs to generated owner",
      session.user?.email === fixture.accounts[0].email,
    );
    const configuration = await call(
      owner,
      "/api/payments/config/",
      undefined,
      200,
      "paymentConfig",
    );
    check("Checkout remains test-only", configuration.mode === "test");
    const payload = { ...callback, orderId: fixture.orderId };
    await call(
      owner,
      "/api/payments/verify/",
      {
        ...payload,
        razorpay_signature:
          callback.razorpay_signature[0] === "0"
            ? "1".repeat(64)
            : "0".repeat(64),
      },
      400,
      "error",
    );
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1100));
      const verified = await call(
        owner,
        "/api/payments/verify/",
        payload,
        200,
        "paymentStatus",
      );
      check(
        `Verification ${i + 1} preserves paid test order`,
        verified.status === "paid" &&
          verified.mode === "test" &&
          verified.orderId === fixture.orderId,
      );
    }
    const history = await call(owner, "/api/orders/", undefined, 200, "orders");
    const orders = history.orders.filter(
      (order) => order.orderId === fixture.orderId,
    );
    check(
      "History contains one paid order and one captured payment",
      orders.length === 1 &&
        orders[0].status === "paid" &&
        orders[0].payments.length === 1 &&
        orders[0].payments[0].status === "captured",
    );
    const cart = await call(owner, "/api/cart/", undefined, 200, "cart");
    check(
      "Purchased draft stays removed",
      !cart.items.some((item) => item.id === fixture.itemId),
    );
    await call(
      foreign,
      "/api/auth/sign-in/email-otp/",
      foreignAccount,
      200,
      "auth",
    );
    await call(
      foreign,
      "/api/profile/",
      {
        name: "Acceptance Fixture",
        mobile: "9876543210",
        whatsappMobile: "9876543210",
        state: "Tamil Nadu",
      },
      200,
      "profile",
    );
    await call(
      foreign,
      "/api/payments/status/",
      { orderId: fixture.orderId },
      404,
      "error",
    );
    await call(foreign, "/api/payments/verify/", payload, 404, "error");
    const otherHistory = await call(
      foreign,
      "/api/orders/",
      undefined,
      200,
      "orders",
    );
    check(
      "Foreign account cannot see purchased order",
      otherHistory.orders.length === 0,
    );
    await call(foreign, "/api/auth/sign-out/", {}, 200, "auth");
    report.status = "PASS";
  } catch (error) {
    report.status = "FAIL";
    report.failure = error.name;
  } finally {
    await browser.close();
  }
  return report;
}
