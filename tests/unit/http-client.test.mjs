import assert from "node:assert/strict";
import test from "node:test";
import {
  requestJSON,
  retryAfterMilliseconds,
  retryDelay,
} from "../../src/lib/browser/http.js";

test("Retry-After accepts delay seconds or HTTP dates without numeric date coercion", () => {
  const now = Date.UTC(2026, 0, 1);
  assert.equal(retryAfterMilliseconds("3", now), 3000);
  assert.equal(
    retryAfterMilliseconds(new Date(now + 5000).toUTCString(), now),
    5000,
  );
  assert.equal(
    retryAfterMilliseconds(new Date(now - 5000).toUTCString(), now),
    0,
  );
  for (const value of [
    null,
    "",
    "-1",
    "1.5",
    "Infinity",
    "1e3",
    "9".repeat(100),
  ])
    assert.equal(retryAfterMilliseconds(value, now), null);
  assert.equal(
    retryDelay(0, 1000, () => 0),
    1000,
  );
  assert.equal(
    retryDelay(2, 1000, () => 0.5),
    1500,
  );
  assert.equal(
    retryDelay(10, null, () => 1),
    2000,
  );
});

test("safe reads recover once with credentials, cancellation and redirect guards", async () => {
  let calls = 0;
  const scope = {
    fetch: async (path, options) => {
      assert.equal(path, "/api/session/");
      assert.equal(options.credentials, "same-origin");
      assert.equal(options.redirect, "error");
      assert(options.signal instanceof AbortSignal);
      return ++calls === 1
        ? Response.json({ error: "Retry" }, { status: 503 })
        : Response.json({ user: null });
    },
  };
  assert.deepEqual(await requestJSON(scope, "/api/session/"), { user: null });
  assert.equal(calls, 2);
});

test("first-party requests and retries stay on the loaded deployment without changing caller headers", async (t) => {
  const previous = process.env.NEXT_DEPLOYMENT_ID;
  t.after(() => {
    if (previous === undefined) delete process.env.NEXT_DEPLOYMENT_ID;
    else process.env.NEXT_DEPLOYMENT_ID = previous;
  });
  process.env.NEXT_DEPLOYMENT_ID = "prior-deployment";
  const headers = new Headers({ "Content-Type": "application/json" });
  let calls = 0;
  await requestJSON(
    {
      fetch: async (_, options) => {
        assert.equal(
          options.headers.get("x-deployment-id"),
          "prior-deployment",
        );
        assert.equal(options.headers.get("content-type"), "application/json");
        return ++calls === 1
          ? Response.json({}, { status: 503 })
          : Response.json({ user: null });
      },
    },
    "/api/session/",
    { headers },
  );
  assert.equal(calls, 2);
  assert.equal(headers.get("x-deployment-id"), null);
  delete process.env.NEXT_DEPLOYMENT_ID;
  await requestJSON(
    {
      fetch: async (_, options) => {
        assert.equal(options.headers.get("x-deployment-id"), null);
        return Response.json({ user: null });
      },
    },
    "/api/session/",
  );
});

test("HTTP dates accept all required UTC formats and reject normalized invalid dates", () => {
  const now = Date.UTC(2026, 0, 1);
  for (const date of [
    "Thu, 01 Jan 2026 00:00:05 GMT",
    "Thursday, 01-Jan-26 00:00:05 GMT",
    "Thu Jan  1 00:00:05 2026",
  ]) {
    assert.equal(retryAfterMilliseconds(date, now), 5000);
    for (const reference of [
      "Thu, 01 Jan 2026 00:00:00 GMT",
      "Thursday, 01-Jan-26 00:00:00 GMT",
      "Thu Jan  1 00:00:00 2026",
    ]) {
      assert.equal(
        retryAfterMilliseconds(date, now + 86400000, reference),
        5000,
      );
    }
  }
  assert.equal(
    retryAfterMilliseconds("Sunday, 06-Nov-94 08:49:37 GMT", now),
    0,
  );
  const fiftyYears = Date.UTC(2076, 0, 1) - now;
  assert.equal(
    retryAfterMilliseconds("Wednesday, 01-Jan-76 00:00:00 GMT", now),
    fiftyYears,
  );
  assert.equal(
    retryAfterMilliseconds("Wednesday, 01-Jan-76 00:00:01 GMT", now),
    0,
  );
  for (const date of [
    "Thu, 32 Jan 2026 00:00:05 GMT",
    "Thu, 31 Feb 2026 00:00:05 GMT",
    "Thu, 01 Bad 2026 00:00:05 GMT",
    "Thu, 01 Jan 2026 24:00:05 GMT",
    "Thu, 01 Jan 2026 00:60:05 GMT",
    "Thu, 01 Jan 2026 00:00:61 GMT",
    "Thu, 01 Jan 2026 00:00:05 PST",
    "2026-01-01T00:00:05Z",
  ])
    assert.equal(retryAfterMilliseconds(date, now), null, date);
  assert.equal(retryAfterMilliseconds("Wed, 31 Dec 2025 23:59:60 GMT", now), 0);
});

test("full jitter spreads retries within exponentially capped windows and GET attempts stay bounded", async () => {
  for (const [attempt, cap] of [
    [0, 250],
    [1, 500],
    [2, 1000],
    [3, 2000],
    [20, 2000],
  ]) {
    const delays = Array.from({ length: 100 }, (_, index) =>
      retryDelay(attempt, 1500, () => index / 100),
    );
    assert(
      delays.every(
        (delay) =>
          Number.isInteger(delay) && delay >= 1500 && delay <= 1500 + cap,
      ),
    );
    assert.equal(
      new Set(delays).size,
      100,
      "Clients must not collapse onto one retry time",
    );
    assert.equal(
      retryDelay(attempt, 1500, () => 1),
      1500 + cap,
    );
  }
  let calls = 0;
  await assert.rejects(
    requestJSON(
      {
        fetch: async () => {
          calls++;
          return Response.json(
            { error: "Unavailable", code: "UNAVAILABLE" },
            { status: 503 },
          );
        },
      },
      "/api/orders/",
      {},
      { retries: 2 },
    ),
    { status: 503 },
  );
  assert.equal(calls, 3, "Two retries must mean at most three total attempts");
});

test("writes, auth failures, conflicts and malformed success bodies are never replayed", async () => {
  for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
    let calls = 0;
    await assert.rejects(
      requestJSON(
        {
          fetch: async () => {
            calls++;
            return Response.json(
              { error: "Uncertain", code: "UNAVAILABLE" },
              { status: 503 },
            );
          },
        },
        "/api/cart/",
        { method },
      ),
      { status: 503 },
    );
    assert.equal(calls, 1, method);
  }
  for (const status of [400, 401, 403, 409]) {
    let calls = 0;
    await assert.rejects(
      requestJSON(
        {
          fetch: async () => {
            calls++;
            return Response.json({ error: "Denied" }, { status });
          },
        },
        "/api/cart/",
      ),
      { status },
    );
    assert.equal(calls, 1);
  }
  for (const response of [
    new Response("<html>proxy secret</html>"),
    Response.json(null),
    Response.json([]),
    new Response(Buffer.from([0xff]), {
      headers: { "Content-Type": "application/json" },
    }),
  ]) {
    await assert.rejects(
      requestJSON(
        { fetch: async () => response },
        "/api/session/",
        {},
        { message: "Safe failure" },
      ),
      { message: "Safe failure", code: "INVALID_RESPONSE" },
    );
  }
});

test("large Retry-After surfaces the delay instead of retrying early", async () => {
  let calls = 0;
  await assert.rejects(
    requestJSON(
      {
        fetch: async () => {
          calls++;
          return Response.json(
            { error: "Wait", code: "RATE_LIMITED" },
            { status: 429, headers: { "Retry-After": "60" } },
          );
        },
      },
      "/api/session/",
      {},
      { timeoutMs: 100 },
    ),
    { status: 429, retryAfter: 60 },
  );
  assert.equal(calls, 1);
});

test("dated Retry-After uses the server clock and does not retry before its minimum", async () => {
  const serverNow = Date.UTC(2026, 0, 1);
  const serverDate = new Date(serverNow).toUTCString();
  const retryDate = new Date(serverNow + 60000).toUTCString();
  for (const skew of [-86400000, 0, 86400000]) {
    assert.equal(
      retryAfterMilliseconds(retryDate, serverNow + skew, serverDate),
      60000,
    );
    assert.equal(
      retryAfterMilliseconds("60", serverNow + skew, serverDate),
      60000,
    );
  }
  for (const date of [undefined, null, "", "1", "invalid", "Thu, invalid"]) {
    assert.equal(
      retryAfterMilliseconds(retryDate, serverNow + 10000, date),
      50000,
    );
  }
  assert.equal(retryAfterMilliseconds(serverDate, serverNow, retryDate), 0);
  let calls = 0;
  await assert.rejects(
    requestJSON(
      {
        fetch: async () => {
          calls++;
          return Response.json(
            { error: "Wait", code: "RATE_LIMITED" },
            {
              status: 429,
              headers: { "Retry-After": retryDate, Date: serverDate },
            },
          );
        },
      },
      "/api/session/",
      {},
      { timeoutMs: 100 },
    ),
    { status: 429, retryAfter: 60 },
  );
  assert.equal(calls, 1);
});

test("the single deadline covers stalled headers and body; cancellation and size bounds close streams", async () => {
  await assert.rejects(
    requestJSON(
      {
        fetch: async (_, { signal }) =>
          new Promise((_, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            }),
          ),
      },
      "/api/session/",
      {},
      { timeoutMs: 20 },
    ),
    { name: "TimeoutError" },
  );
  let cancelled = false;
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('{"partial":'));
    },
    cancel() {
      cancelled = true;
      return new Promise(() => {});
    },
  });
  await assert.rejects(
    requestJSON(
      {
        fetch: async () =>
          new Response(stream, {
            headers: { "Content-Type": "application/json" },
          }),
      },
      "/api/session/",
      {},
      { timeoutMs: 20 },
    ),
    { name: "TimeoutError" },
  );
  assert(cancelled);
  await assert.rejects(
    requestJSON(
      { fetch: async () => Response.json({ value: "x".repeat(1000) }) },
      "/api/session/",
      {},
      { maxBytes: 20 },
    ),
    { code: "INVALID_RESPONSE" },
  );
  const controller = new AbortController();
  let calls = 0;
  const promise = requestJSON(
    {
      signal: controller.signal,
      fetch: async () => {
        calls++;
        return Response.json(
          { error: "Wait" },
          { status: 429, headers: { "Retry-After": "5" } },
        );
      },
    },
    "/api/session/",
  );
  setTimeout(() => controller.abort(), 10);
  await assert.rejects(promise, { name: "AbortError" });
  assert.equal(calls, 1);
});

test("arbitrary destinations cannot receive first-party credentials", async () => {
  for (const path of [
    "https://other.invalid/api/",
    "//other.invalid/api/",
    "/api/\\other.invalid",
  ]) {
    await assert.rejects(
      requestJSON(
        { fetch: () => assert.fail("Network must not be contacted") },
        path,
      ),
      TypeError,
    );
  }
});

test("failure classification preserves correlation on malformed bodies and marks uncertain writes", async () => {
  const id = "01234567-89ab-4cde-8f01-234567890abc";
  await assert.rejects(
    requestJSON(
      {
        fetch: async () =>
          new Response("not JSON", {
            headers: { "x-request-id": id },
          }),
      },
      "/api/cart/",
      { method: "PUT" },
    ),
    {
      code: "INVALID_RESPONSE",
      kind: "invalid-response",
      requestId: id,
      uncertain: true,
    },
  );
  let calls = 0;
  await assert.rejects(
    requestJSON(
      {
        fetch: async () => {
          calls++;
          throw new TypeError("private network details");
        },
      },
      "/api/cart/",
      { method: "PUT" },
    ),
    {
      code: "NETWORK_ERROR",
      kind: "network",
      uncertain: true,
      message: "Please try again shortly.",
    },
  );
  assert.equal(calls, 1);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    requestJSON(
      { signal: controller.signal, fetch: () => assert.fail() },
      "/api/cart/",
      { method: "PUT" },
    ),
    {
      name: "AbortError",
      kind: "cancelled",
      uncertain: false,
    },
  );
  await assert.rejects(
    requestJSON(
      {
        fetch: async () =>
          Response.json(
            { error: "Conflict", code: "CART_CONFLICT" },
            { status: 409 },
          ),
      },
      "/api/cart/",
      { method: "PUT" },
    ),
    {
      status: 409,
      kind: "http",
      uncertain: false,
    },
  );
});

test("API path normalization cannot escape the API or conceal fragments and controls", async () => {
  for (const path of [
    "/api/../login",
    "/api/%2e%2e/login",
    "/api/session/#ignored",
    "/api/\nsession/",
  ])
    await assert.rejects(
      requestJSON({ fetch: () => assert.fail() }, path),
      TypeError,
    );
});

test("only explicit admin preparation requests may use the extended deadline", async () => {
  const scope = {
    fetch: async () =>
      new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      }),
    signal: new AbortController().signal,
  };
  const path =
    "/api/admin/templates/11111111-1111-4111-8111-111111111111/prepare/";
  assert.deepEqual(
    await requestJSON(scope, path, { method: "POST" }, { timeoutMs: 180000 }),
    { ok: true },
  );
  await assert.rejects(
    requestJSON(scope, path, { method: "GET" }, { timeoutMs: 180000 }),
    /Invalid HTTP request policy/,
  );
  await assert.rejects(
    requestJSON(scope, "/api/cart/", { method: "POST" }, { timeoutMs: 180000 }),
    /Invalid HTTP request policy/,
  );
});

test("admin uploads, translation review and publishing have their own longer deadlines", async () => {
  const scope = {
    fetch: async () =>
      new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
      }),
    signal: new AbortController().signal,
  };
  const template = "/api/admin/templates/11111111-1111-4111-8111-111111111111";
  for (const [path, method, timeoutMs] of [
    [`${template}/complete/`, "POST", 245000],
    [`${template}/chunks/7/`, "PUT", 90000],
    [`${template}/translations/`, "GET", 120000],
    [`${template}/translations/`, "PUT", 120000],
    [`${template}/publish/`, "POST", 120000],
  ]) {
    // The policy is accepted (the response then fails its contract check).
    const outcome = await requestJSON(
      scope,
      path,
      { method },
      { timeoutMs },
    ).catch((error) => error);
    assert.doesNotMatch(
      String(outcome?.message),
      /Invalid HTTP request policy/,
      `${method} ${path}`,
    );
  }
  for (const [path, method, timeoutMs] of [
    [`${template}/chunks/7/`, "PUT", 120000],
    [`${template}/chunks/7/`, "GET", 90000],
    [`${template}/translations/`, "POST", 60000],
    [`${template}/translations/status/`, "GET", 60000],
    ["/api/cart/", "PUT", 90000],
  ])
    await assert.rejects(
      requestJSON(scope, path, { method }, { timeoutMs }),
      /Invalid HTTP request policy/,
      `${method} ${path}`,
    );
});
