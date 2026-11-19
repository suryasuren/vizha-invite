import assert from "node:assert/strict";
import { chromium } from "playwright";
import { responseSchemas } from "../../src/server/api/contracts.js";
import { hostedOrigin } from "./hosted-edge-probes.mjs";
import { operations } from "../api/operations.mjs";

export async function hostedAuthorizationProbes(
  fixture,
  expectedOrigin,
  resetOwnerProfileLimit,
) {
  assert.equal(typeof resetOwnerProfileLimit, "function");
  const origin = hostedOrigin(expectedOrigin).origin;
  assert.equal(fixture.origin, origin);
  assert.match(fixture.runId, /^[a-f0-9-]{36}$/);
  assert.deepEqual(
    fixture.accounts.map((account) => account.email),
    ["a", "b"].map(
      (suffix) => `acceptance-${fixture.runId}-${suffix}@example.invalid`,
    ),
  );
  assert.match(fixture.itemId, /^[a-f0-9-]{36}$/);
  const report = {
    status: "RUNNING",
    origin,
    checkedAt: new Date().toISOString(),
    scope:
      "Two generated accounts only. No real emails, provider orders or payments. Actual HTTPS routes, schemas, authorization, origin rejection and account-scoped rate recovery.",
    checks: [],
  };
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const check = (name, passed) => {
    report.checks.push({ name, status: passed ? "PASS" : "FAIL" });
    assert.ok(passed, name);
  };
  try {
    const contexts = await Promise.all(
      [0, 1, 2].map(() => browser.newContext()),
    );
    const [guest, owner, other] = contexts;
    let sequence = 0;
    const requestIds = new Set();
    const forgedRequestId = "00000000-0000-4000-8000-000000000000";
    const call = async (context, path, method = "GET", data, options = {}) => {
      const headers = {
        Accept: "application/json",
        "X-Request-Id": forgedRequestId,
        ...(method === "GET"
          ? {}
          : { Origin: origin, "Content-Type": "application/json" }),
        ...options.headers,
      };
      if (options.omitOrigin) delete headers.Origin;
      const response = await context.request.fetch(origin + path, {
        method,
        timeout: 20000,
        maxRedirects: 0,
        headers,
        ...(data === undefined ? {} : { data }),
      });
      const json = await response.json();
      const label = `${++sequence} ${method} ${path}`;
      check(
        `${label}: expected HTTP ${options.status || 200}, received ${response.status()}`,
        response.status() === (options.status || 200),
      );
      check(
        `${label}: runtime response schema`,
        responseSchemas[
          options.schema || (response.status() >= 400 ? "error" : "auth")
        ].safeParse(json).success,
      );
      check(
        `${label}: private response`,
        /no-store/.test(response.headers()["cache-control"] || ""),
      );
      check(
        `${label}: correlation and MIME safety`,
        /^[a-f0-9-]{36}$/.test(response.headers()["x-request-id"] || "") &&
          response.headers()["x-request-id"] !== forgedRequestId &&
          !requestIds.has(response.headers()["x-request-id"]) &&
          response.headers()["x-content-type-options"] === "nosniff",
      );
      requestIds.add(response.headers()["x-request-id"]);
      if (options.code)
        check(`${label}: stable error code`, json.code === options.code);
      return { json, headers: response.headers() };
    };
    const itemPath = `/api/cart/items/${fixture.itemId}/`;
    const privateRoutes = [
      ["/api/cart/", "GET"],
      ["/api/cart/", "PUT", {}],
      [itemPath, "PUT", {}],
      [itemPath, "DELETE", {}],
      ["/api/orders/", "GET"],
      ["/api/profile/", "POST", {}],
      ["/api/payments/orders/", "POST", {}],
      ["/api/payments/verify/", "POST", {}],
      ["/api/payments/status/", "POST", {}],
    ];
    for (const route of privateRoutes)
      await call(guest, ...[route[0], route[1], route[2]], {
        status: 401,
        code: "UNAUTHENTICATED",
      });
    const profile = {
      name: "Acceptance Fixture",
      mobile: "9876543210",
      whatsappMobile: "9876543210",
      state: "Tamil Nadu",
    };
    for (const [index, context] of [owner, other].entries()) {
      await call(
        context,
        "/api/auth/sign-in/email-otp/",
        "POST",
        fixture.accounts[index],
      );
      for (const route of privateRoutes.filter(
        ([path]) => path !== "/api/profile/",
      ))
        await call(context, ...[route[0], route[1], route[2]], {
          status: 403,
          code: "PROFILE_REQUIRED",
        });
      await call(context, "/api/profile/", "POST", profile, {
        schema: "profile",
      });
      const session = await call(context, "/api/session/", "GET", undefined, {
        schema: "session",
      });
      check(
        `Account ${index + 1}: server identity and onboarding`,
        session.json.user.email === fixture.accounts[index].email &&
          session.json.needsOnboarding === false,
      );
      const history = await call(context, "/api/orders/", "GET", undefined, {
        schema: "orders",
      });
      check(
        `Account ${index + 1}: empty purchase history`,
        history.json.orders.length === 0,
      );
    }
    const catalogue = await call(
      guest,
      "/api/storefront/catalogue/",
      "GET",
      undefined,
      { schema: "storefront" },
    );
    const item = {
      version: 1,
      id: fixture.itemId,
      design: catalogue.json.products[0].id,
      language: "en",
      origin: "basic",
      basic: { heading: "Acceptance fixture only" },
      updatedAt: Date.now(),
    };
    const saved = await call(
      owner,
      itemPath,
      "PUT",
      { item, expectedUpdatedAt: null },
      { schema: "cart" },
    );
    const snapshot = saved.json.items.find((row) => row.id === item.id);
    check(
      "Owner saves one fixture item",
      saved.json.revision === 1 && !!snapshot,
    );
    await call(
      owner,
      itemPath,
      "PUT",
      { item, expectedUpdatedAt: null },
      { status: 409, code: "CART_CONFLICT" },
    );
    const foreign = await call(
      other,
      itemPath,
      "DELETE",
      { expectedUpdatedAt: snapshot.updatedAt },
      { schema: "cart" },
    );
    check(
      "Foreign deletion remains scoped to the empty caller cart",
      foreign.json.items.length === 0,
    );
    const csrfOperations = operations.filter(([, , , , , security]) =>
      security.includes("origin"),
    );
    report.csrf = {
      operations: csrfOperations.length,
      casesPerOperation: 4,
      providerWebhookException:
        "Exact raw-body signature and durable replay protection; it does not authorize with browser cookies.",
    };
    for (const [path, method] of csrfOperations) {
      const target =
        "/api" + path.replace("{id}", fixture.itemId).replace("{part}", "0");
      for (const scenario of [
        { omitOrigin: true },
        { headers: { Origin: "https://untrusted.invalid" } },
        { headers: { Origin: "null" } },
        { headers: { Origin: origin, "Sec-Fetch-Site": "cross-site" } },
      ])
        await call(
          owner,
          target,
          method.toUpperCase(),
          {},
          { status: 403, ...scenario },
        );
    }
    for (const path of [
      "/api/payments/orders/",
      "/api/payments/verify/",
      "/api/payments/status/",
    ])
      await call(
        owner,
        path,
        "POST",
        {},
        { status: 400, code: "INVALID_REQUEST" },
      );
    for (const bad of ["{", Buffer.from([0xc3, 0x28]), "{}"])
      await call(owner, itemPath, "PUT", bad, { status: 400 });
    await call(owner, itemPath, "PUT", "{}", {
      status: 415,
      headers: { "Content-Type": "text/plain" },
    });
    for (const [path, method, limit] of [
      ["/api/cart/", "PUT", 4 * 1024 * 1024],
      ["/api/payments/orders/", "POST", 4 * 1024 * 1024],
      ["/api/profile/", "POST", 16384],
      ["/api/payments/status/", "POST", 16384],
      ["/api/payments/verify/", "POST", 16384],
    ])
      await call(
        owner,
        path,
        method,
        JSON.stringify({ padding: "x".repeat(limit) }),
        {
          status: 413,
          code: "INVALID_REQUEST",
        },
      );
    await call(
      owner,
      "/api/cart/",
      "PUT",
      { revision: 1, items: [snapshot, snapshot] },
      {
        status: 400,
        code: "INVALID_CART",
      },
    );
    await call(
      owner,
      "/api/cart/",
      "PUT",
      { revision: 0, items: [snapshot] },
      {
        status: 409,
        code: "CART_CONFLICT",
      },
    );
    await call(
      owner,
      "/api/profile/",
      "POST",
      { ...profile, userId: "foreign-account" },
      {
        status: 400,
        code: "INVALID_PROFILE",
      },
    );
    const unchanged = await call(owner, "/api/cart/", "GET", undefined, {
      schema: "cart",
    });
    check(
      "Rejected and foreign mutations preserve owner revision and snapshot",
      JSON.stringify(unchanged.json) === JSON.stringify(saved.json),
    );
    await resetOwnerProfileLimit();
    const burstStarted = performance.now();
    const first = await call(owner, "/api/profile/", "POST", profile, {
      schema: "profile",
    });
    for (let i = 0; i < 9; i++)
      await call(owner, "/api/profile/", "POST", profile, {
        schema: "profile",
      });
    const limited = await call(
      owner,
      "/api/profile/",
      "POST",
      { ...profile, name: "Must not persist" },
      { status: 429, code: "RATE_LIMITED" },
    );
    const retry = Number(limited.headers["retry-after"]);
    check(
      "Measured profile burst fits within one rate window",
      performance.now() - burstStarted < 60000,
    );
    check(
      "Hosted 429 has a bounded integer Retry-After",
      Number.isInteger(retry) && retry >= 1 && retry <= 60,
    );
    const isolated = await call(other, "/api/profile/", "POST", profile, {
      schema: "profile",
    });
    check(
      "Rate limit is isolated to the caller account",
      !!isolated.json.profile,
    );
    const afterLimit = await call(owner, "/api/session/", "GET", undefined, {
      schema: "session",
    });
    check(
      "Rejected rate-limited mutation does not persist",
      afterLimit.json.profile.name === first.json.profile.name,
    );
    report.rateRecovery = { retryAfterSeconds: retry, status: "WAITING" };
    await new Promise((resolve) => setTimeout(resolve, retry * 1000 + 1000));
    await call(owner, "/api/profile/", "POST", profile, { schema: "profile" });
    report.rateRecovery.status = "PASS";
    for (const context of [owner, other]) {
      await call(context, "/api/auth/sign-out/", "POST", {});
      for (const route of privateRoutes)
        await call(context, ...[route[0], route[1], route[2]], {
          status: 401,
          code: "UNAUTHENTICATED",
        });
    }
    report.status = "PASS";
  } catch (error) {
    report.status = "FAIL";
    report.failure = error.name;
  } finally {
    await browser.close();
  }
  return report;
}
