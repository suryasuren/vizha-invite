import test from "node:test";
import assert from "node:assert/strict";
import {
  pageParameter,
  categoryParameter,
  storefrontParameters,
} from "../../src/server/query";
import { readJSON, apiError } from "../../src/server/http";
import { BackendError } from "../../src/server/environment";
import ingressRateLimit from "../../netlify/functions/api-rate-limit.mjs";

test("storefront summary and document queries preserve legacy defaults and reject ambiguous selectors", () => {
  assert.deepEqual(storefrontParameters(new URLSearchParams()), {
    page: 1,
    summary: false,
    design: undefined,
  });
  assert.deepEqual(
    storefrontParameters(new URLSearchParams("summary=true&page=2")),
    { page: 2, summary: true, design: undefined },
  );
  assert.deepEqual(
    storefrontParameters(new URLSearchParams("design=2147483647")),
    { page: 1, summary: false, design: 2147483647 },
  );
  for (const query of [
    "summary=1",
    "summary=",
    "summary=true&summary=true",
    "design=1&design=2",
    "design=1&summary=true",
    "design=1&page=2",
    "design=0",
    "design=-1",
    "design=01",
    "design=1.0",
    "design=2147483648",
    "design=NaN",
    "design=1%20OR%201=1",
  ])
    assert.throws(() => storefrontParameters(new URLSearchParams(query)), {
      status: 400,
      code: "INVALID_QUERY",
    });
});

test("host ingress rejection preserves JSON, Retry-After and empty HEAD semantics without consuming input", async () => {
  for (const method of ["GET", "HEAD", "POST"]) {
    const request = new Request("https://example.invalid/_api/rate-limit/", {
      method,
      ...(method === "POST" ? { body: "private-untrusted-request" } : {}),
    });
    const response = await ingressRateLimit(request);
    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "60");
    assert.match(response.headers.get("cache-control") || "", /no-store/);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.match(response.headers.get("x-request-id") || "", /^[a-f0-9-]{36}$/);
    assert.equal(request.bodyUsed, false);
    if (method === "HEAD") assert.equal(await response.text(), "");
    else
      assert.deepEqual(await response.json(), {
        code: "RATE_LIMITED",
        error: "Too many requests. Please wait and try again.",
      });
  }
});

test("pagination and filters reject ambiguous values with safe client error contracts", async () => {
  assert.equal(pageParameter(new URLSearchParams()), 1);
  for (const value of ["1", "50", "10000"])
    assert.equal(
      pageParameter(new URLSearchParams({ page: value })),
      Number(value),
    );
  for (const value of [
    "",
    "0",
    "-1",
    "01",
    "1.0",
    "1e2",
    "0x10",
    " 1",
    "+1",
    "10001",
    "Infinity",
    "NaN",
    "1".repeat(200),
  ]) {
    assert.throws(() => pageParameter(new URLSearchParams({ page: value })), {
      status: 400,
      code: "INVALID_QUERY",
    });
  }
  for (const query of ["page=1&page=2", "page=1&page=1"])
    assert.throws(() => pageParameter(new URLSearchParams(query)), {
      code: "INVALID_QUERY",
    });
  assert.equal(categoryParameter(new URLSearchParams()), undefined);
  assert.equal(
    categoryParameter(new URLSearchParams("category=wedding-invites")),
    "wedding-invites",
  );
  for (const query of [
    "category=",
    "category=a",
    "category=a/b",
    "category=Wedding",
    "category=wedding&category=birthday",
    "category=" + "a".repeat(81),
  ])
    assert.throws(() => categoryParameter(new URLSearchParams(query)), {
      status: 400,
      code: "INVALID_QUERY",
    });
  const response = apiError(
    new BackendError("Invalid page.", 400, "INVALID_QUERY"),
  );
  assert.equal(response.status, 400);
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(await response.json(), {
    error: "Invalid page.",
    code: "INVALID_QUERY",
  });
});

test("JSON decoding preserves multilingual text and rejects corrupt UTF-8 before mutation", async () => {
  const request = (
    body: string | Uint8Array,
    contentType = "application/json",
  ) =>
    new Request("https://example.test/", {
      method: "POST",
      headers: { "Content-Type": contentType },
      body: body as BodyInit,
    });
  const value = { name: "தமிழ் తెలుగు ಕನ್ನಡ മലയാളം हिन्दी", text: "🎉\uFFFD" };
  assert.deepEqual(await readJSON(request(JSON.stringify(value))), value);
  for (const bytes of [
    [0xc3],
    [0xc0, 0xaf],
    [0xed, 0xa0, 0x80],
    [0xf4, 0x90, 0x80, 0x80],
  ]) {
    const malformed = Buffer.concat([
      Buffer.from('{"name":"'),
      Buffer.from(bytes),
      Buffer.from('"}'),
    ]);
    await assert.rejects(readJSON(request(malformed)), {
      status: 400,
      code: "INVALID_REQUEST",
    });
  }
  await assert.rejects(readJSON(request('{"unfinished":')), {
    status: 400,
    code: "INVALID_REQUEST",
  });
  await assert.rejects(readJSON(request("{}", "application/jsonp")), {
    status: 415,
  });
  await assert.rejects(readJSON(request('{"name":"large"}'), 4), {
    status: 413,
  });
  assert.deepEqual(
    await readJSON(request("{}", "Application/JSON; charset=utf-8")),
    {},
  );
});
