import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { validateAPIResponse } from "../../src/lib/browser/api-contracts.generated.js";
import { responseSchemas } from "../../src/server/api/contracts.js";
import { requestJSON } from "../../src/lib/browser/http.js";

test("browser and server contracts agree on required fields, types and bounded arrays", () => {
  const cases = [
    ["/api/session/", "GET", "session", { user: null }],
    [
      "/api/orders/",
      "GET",
      "orders",
      {
        page: 1,
        hasMore: false,
        orders: [],
        counts: { all: 0, paid: 0, failed: 0, cancelled: 0 },
      },
    ],
    [
      "/api/storefront/catalogue/",
      "GET",
      "storefront",
      {
        page: 1,
        hasMore: false,
        products: [],
        featuredIds: [],
        homeFeaturedIds: [],
      },
    ],
    ["/api/cart/", "PUT", "cartWrite", { revision: 1, items: [] }],
    [
      "/api/payments/status/",
      "POST",
      "paymentStatus",
      { status: "paid", orderId: "order_test", mode: "test" },
    ],
    ["/api/auth/sign-out/", "POST", "auth", { ok: true }],
  ];
  for (const [path, method, name, valid] of cases) {
    assert(responseSchemas[name].safeParse(valid).success);
    assert(validateAPIResponse(path, method, valid));
    assert(
      validateAPIResponse(path, method, { ...valid, futureCompatibleField: 1 }),
    );
    for (const key of Object.keys(valid)) {
      const missing = { ...valid };
      delete missing[key];
      assert.equal(
        validateAPIResponse(path, method, missing),
        responseSchemas[name].safeParse(missing).success,
        `${path} missing ${key}`,
      );
      for (const replacement of [null, "unexpected", -1, [], {}, false]) {
        const changed = { ...valid, [key]: replacement };
        assert.equal(
          validateAPIResponse(path, method, changed),
          responseSchemas[name].safeParse(changed).success,
          `${path} malformed ${key}`,
        );
      }
    }
  }
});

test("browser contracts contain no runtime validation framework and stay small", async () => {
  const source = await readFile(
    new URL(
      "../../src/lib/browser/api-contracts.generated.js",
      import.meta.url,
    ),
    "utf8",
  );
  // Video cart snapshots add a bounded, typed wording map to the shared cart DTO.
  assert(source.length < 31000);
  assert.doesNotMatch(source, /\bimport\b|\beval\s*\(|new Function/);
});

test("success envelopes with missing DTO fields or unsupported versions are not replayed", async () => {
  for (const [data, headers] of [
    [{ orders: "not-an-array" }, {}],
    [{ page: 1, hasMore: false, orders: [] }, { "X-API-Version": "2" }],
  ]) {
    let calls = 0;
    await assert.rejects(
      requestJSON(
        {
          fetch: async () => {
            calls++;
            return Response.json(data, { headers });
          },
        },
        "/api/orders/",
      ),
      { code: "INVALID_RESPONSE", kind: "invalid-response" },
    );
    assert.equal(calls, 1);
  }
});
