import assert from "node:assert/strict";
import test from "node:test";
import { acceptsJSON } from "../../src/server/api/negotiation.js";
import { observed } from "../../src/server/observability.js";
import { responseSchemas } from "../../src/server/api/contracts.js";

test("JSON negotiation respects specific exclusions, qualities and malformed parameters", () => {
  for (const accept of [
    null,
    "",
    "*/*",
    "application/*",
    "application/json",
    "APPLICATION/JSON",
    "text/html, */*;q=0.1",
    "application/json;q=0.001",
  ])
    assert(acceptsJSON(accept), accept);
  for (const accept of [
    "text/html",
    "application/xml",
    "application/json;q=0, */*;q=1",
    "application/*;q=0, */*",
    "application/json;q=2",
    "application/json;q=1;q=0.5",
    "application/json;charset=wrong;q=1",
    "application/json;q=0.0001",
  ])
    assert.equal(acceptsJSON(accept), false, accept);
});

test("incompatible requests cannot invoke business mutations and remain correlated", async () => {
  let calls = 0;
  const operation = observed("acceptance.write", () => {
    calls++;
    return Response.json({ ok: true });
  });
  for (const [headers, status, code] of [
    [{ Accept: "text/html" }, 406, "NOT_ACCEPTABLE"],
    [{ "X-API-Version": "2" }, 400, "UNSUPPORTED_API_VERSION"],
  ]) {
    const response = await operation(
      new Request("https://example.test/api/profile/", {
        method: "POST",
        headers,
      }),
    );
    assert.equal(response.status, status);
    assert.equal(response.headers.get("x-api-version"), "1");
    assert.match(response.headers.get("x-request-id"), /^[a-f0-9-]{36}$/);
    assert.match(response.headers.get("vary"), /Accept/);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const body = await response.json();
    assert(responseSchemas.error.safeParse(body).success);
    assert.equal(body.code, code);
  }
  assert.equal(calls, 0);
  for (const headers of [
    {},
    { Accept: "application/json", "X-API-Version": "1" },
  ]) {
    const response = await operation(
      new Request("https://example.test/api/profile/", {
        method: "POST",
        headers,
      }),
    );
    assert.equal(response.status, 200);
  }
  assert.equal(calls, 2);
});
