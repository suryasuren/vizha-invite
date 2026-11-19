import assert from "node:assert/strict";
import test from "node:test";
import {
  contractJSON,
  responseSchemas,
  requestSchemas,
} from "../../src/server/api/contracts.js";
import { authErrorCode, errorCodes } from "../../src/server/api/errors.js";
import { PaymentError } from "../../src/server/payments/config.js";
import { observed } from "../../src/server/observability.js";
import { ResponseContractError } from "../../src/server/api/response-error.js";

test("success and readiness payloads cannot contradict their HTTP status", () => {
  for (const status of [201, 204, 301, 400, 429, 500, 503])
    assert.throws(
      () => contractJSON("auth", { ok: true }, status),
      ResponseContractError,
    );
  for (const [state, correct] of [
    ["ready", 200],
    ["unavailable", 503],
  ]) {
    assert.equal(
      contractJSON("health", { status: state }, correct).status,
      correct,
    );
    for (const status of [200, 201, 302, 400, 500, 503]) {
      if (status === correct) continue;
      assert.throws(
        () => contractJSON("health", { status: state }, status),
        ResponseContractError,
      );
    }
  }
});

test("serialization and schema failures are correlated, classified and redacted", async () => {
  const circular = {};
  circular.self = circular;
  const throwing = {
    toJSON() {
      throw Error("private-provider-secret");
    },
  };
  const logs = [];
  const original = console.log;
  console.log = (value) => logs.push(JSON.parse(value));
  try {
    for (const [name, value] of [
      ["session", circular],
      ["session", throwing],
      ["session", undefined],
      ["session", { user: null, secret: 1n }],
      ["session", { user: null, secret: "private-provider-secret" }],
      ["__proto__", {}],
      ["toString", {}],
      ["missing", {}],
    ]) {
      const response = await observed("contract.serialize", () =>
        contractJSON(name, value),
      )();
      const body = await response.json();
      const event = logs.at(-1);
      assert.equal(response.status, 503);
      assert(responseSchemas.error.safeParse(body).success);
      assert.equal(event.failure, "response_contract_invalid");
      assert.equal(event.requestId, body.requestId);
      assert.equal(event.requestId, response.headers.get("x-request-id"));
      assert.equal(event.outcome, "error");
      assert.doesNotMatch(
        JSON.stringify([body, event]),
        /private-provider-secret|self|BigInt|toJSON/,
      );
    }
    assert.equal(logs.length, 8);
  } finally {
    console.log = original;
  }
});

test("invalid output fails closed without leaking data or validation diagnostics", async () => {
  for (const value of [
    { user: null, token: "secret" },
    { user: { id: "id", email: "invalid", name: "Name" } },
    { user: null, profile: { email: "private@example.com" } },
  ]) {
    const handle = observed("contract.test", () =>
      contractJSON("session", value),
    );
    const response = await handle();
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.equal(body.code, "UNAVAILABLE");
    assert.equal(body.requestId, response.headers.get("x-request-id"));
    assert(!JSON.stringify(body).includes("secret"));
    assert(!JSON.stringify(body).includes("private@example.com"));
    assert(!JSON.stringify(body).includes("validation"));
  }
});

test("contract serialization retains dates, all cookies, and private cache protections", async () => {
  const headers = new Headers({ "Content-Length": "999", "Retry-After": "12" });
  headers.append("Set-Cookie", "session=one; HttpOnly; Secure; SameSite=Lax");
  headers.append("Set-Cookie", "session_data=; Max-Age=0; HttpOnly");
  const response = contractJSON("auth", { ok: true }, 200, headers);
  assert.deepEqual(response.headers.getSetCookie(), headers.getSetCookie());
  assert.equal(response.headers.get("content-length"), null);
  assert.equal(response.headers.get("retry-after"), "12");
  assert.match(response.headers.get("cache-control"), /private/);
  const publicResponse = contractJSON("health", { status: "ready" }, 200, {
    "Cache-Control": "public, max-age=30",
  });
  assert.equal(publicResponse.headers.get("vary"), null);
  const value = {
    user: { id: "user", email: "test@example.com", name: "தமிழ்" },
    profile: {
      name: "தமிழ்",
      mobile: "+919876543210",
      state: "Tamil Nadu",
      whatsapp_mobile: "+919876543210",
      onboarding_completed_at: new Date("2026-01-01T00:00:00Z"),
    },
    needsOnboarding: false,
    environment: "staging",
  };
  assert.deepEqual(
    await contractJSON("session", value).json(),
    JSON.parse(JSON.stringify(value)),
  );
});

test("error registry covers payment statuses and shields arbitrary authentication codes", () => {
  for (const status of [
    400, 401, 403, 404, 408, 409, 413, 415, 429, 502, 503,
  ]) {
    const error = new PaymentError("Safe failure", status);
    assert(errorCodes[error.code].includes(status));
    assert(
      responseSchemas.error.safeParse({
        error: error.message,
        code: error.code,
      }).success,
    );
  }
  for (const code of [
    { secret: true },
    ["INVALID_OTP"],
    "postgres://secret",
    "__proto__",
    "UNKNOWN_PROVIDER_ERROR",
  ])
    assert.equal(authErrorCode(code, 400), "AUTH_FAILED");
  assert.equal(
    authErrorCode("EMAIL_TEST_RECIPIENT", 503),
    "EMAIL_TEST_RECIPIENT",
  );
  assert.equal(authErrorCode("OTP_EXPIRED", 400), "INVALID_OTP");
  assert.equal(authErrorCode("anything", 429), "RATE_LIMITED");
});

test("bounded public lists and payment response DTOs reject coercions and secret fields", () => {
  for (const value of [
    {
      products: [],
      page: "1",
      hasMore: false,
      featuredIds: [],
      homeFeaturedIds: [],
    },
    {
      products: [],
      page: 10001,
      hasMore: false,
      featuredIds: [],
      homeFeaturedIds: [],
    },
  ])
    assert(!responseSchemas.storefront.safeParse(value).success);
  const status = {
    orderId: "order_one",
    status: "paid",
    amount: 11800,
    paymentId: "pay_one",
    mode: "test",
  };
  assert(responseSchemas.paymentStatus.safeParse(status).success);
  for (const bad of [
    { ...status, amount: "11800" },
    { ...status, mode: "live" },
    { ...status, secret: "key" },
  ])
    assert(!responseSchemas.paymentStatus.safeParse(bad).success);
});

test("error codes cannot mutate or disagree with their HTTP status on the wire", async () => {
  for (const [code, statuses] of Object.entries(errorCodes)) {
    assert(Object.isFrozen(statuses));
    for (const status of statuses) {
      const response = contractJSON(
        "error",
        { error: "Safe failure", code },
        status,
      );
      assert.equal(response.status, status);
      assert.equal((await response.json()).code, code);
    }
    assert.throws(() => statuses.push(200), TypeError);
    for (const status of [200, 302, 400, 401, 403, 409, 429, 500, 502, 503]) {
      if (statuses.includes(status)) continue;
      assert.throws(
        () => contractJSON("error", { error: "Safe failure", code }, status),
        /contract violation/,
      );
    }
  }
  for (const status of [401, 403, 500, 503])
    assert.equal(authErrorCode("OTP_EXPIRED", status), "AUTH_FAILED");
  const response = await observed("contract.invalid.status", () =>
    contractJSON(
      "error",
      { error: "Internal detail", code: "RATE_LIMITED" },
      200,
    ),
  )();
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "UNAVAILABLE");
});

test("the current checkout DTO accepts null coupons and persisted item extensions", () => {
  const value = {
    items: [
      {
        id: "saved-copy",
        updatedAt: 1700000000000,
        design: 1,
        document: { language: "ta" },
      },
    ],
    details: {
      phone: "+919876543210",
      country: "IN",
      state: "Tamil Nadu",
      invoice: null,
    },
    coupon: null,
    expectedTotal: 11800,
  };
  assert(requestSchemas.paymentOrder.safeParse(value).success);
  for (const patch of [{ coupon: 123 }, { details: null }, { items: [] }])
    assert(
      !requestSchemas.paymentOrder.safeParse({ ...value, ...patch }).success,
    );
});
