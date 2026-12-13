import assert from "node:assert/strict";
import test from "node:test";
import {
  observed,
  reportFailure,
  requestId,
} from "../../src/server/observability.js";

const uuid = /^[a-f0-9-]{36}$/;

test("download navigation accepts browser document headers while retaining correlation and redaction", async () => {
  const logs = [];
  const original = console.log;
  console.log = (value) => logs.push(JSON.parse(value));
  try {
    let calls = 0;
    const handle = observed(
      "delivery.download",
      () => {
        calls++;
        return new Response(null, {
          status: 303,
          headers: {
            Location: "https://example.com/private?signature=secret",
            "Cache-Control": "private, no-store",
            "Referrer-Policy": "no-referrer",
          },
        });
      },
      { representation: "download" },
    );
    const response = await handle(
      new Request("https://example.com/downloads/invitations/id/", {
        headers: {
          Accept: "text/html,application/xhtml+xml",
          Cookie: "private-session",
        },
      }),
    );
    assert.equal(response.status, 303);
    assert.match(response.headers.get("x-request-id"), uuid);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    const rejected = await handle(
      new Request("https://example.com/downloads/invitations/id/", {
        headers: { "X-API-Version": "unsupported" },
      }),
    );
    assert.equal(rejected.status, 400);
    assert.equal(calls, 1);
    assert(!JSON.stringify(logs).includes("secret"));
    assert(!JSON.stringify(logs).includes("private-session"));
  } finally {
    console.log = original;
  }
});

test("concurrent requests keep distinct server-generated correlation IDs and redact input", async () => {
  const logs = [];
  const original = console.log;
  console.log = (value) => logs.push(JSON.parse(value));
  try {
    const handle = observed("cart.read", async (request) => {
      const before = requestId();
      await new Promise((resolve) =>
        setTimeout(resolve, request.headers.get("delay") === "yes" ? 5 : 0),
      );
      assert.equal(requestId(), before);
      return Response.json({ requestId: before });
    });
    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        handle(
          new Request(
            "https://example.com/api/cart/?email=private@example.com",
            {
              headers: {
                "x-request-id": "spoofed-secret",
                Cookie: "secret-session",
                delay: index % 2 ? "yes" : "no",
              },
            },
          ),
        ),
      ),
    );
    const ids = [];
    for (const response of responses) {
      const id = response.headers.get("x-request-id");
      assert.match(id, uuid);
      assert.equal((await response.json()).requestId, id);
      ids.push(id);
    }
    assert.equal(new Set(ids).size, 8);
    assert.equal(logs.length, 8);
    assert(
      logs.every(
        (log) =>
          ids.includes(log.requestId) &&
          log.operation === "cart.read" &&
          log.outcome === "success" &&
          Number.isFinite(log.durationMs),
      ),
    );
    assert.doesNotMatch(
      JSON.stringify(logs),
      /private@example|spoofed|secret-session|Cookie|https:/,
    );
    assert.equal(requestId(), undefined);
  } finally {
    console.log = original;
  }
});

test("unexpected failures expose only a safe classification and matching public reference", async () => {
  const logs = [];
  const original = console.log;
  console.log = (value) => logs.push(JSON.parse(value));
  try {
    const failure = Object.assign(
      new Error("password=secret; SELECT customer_email"),
      { code: "ECONNREFUSED", detail: "card payload" },
    );
    const response = await observed("payments.verify", async () => {
      throw failure;
    })();
    assert.equal(response.status, 503);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const body = await response.json();
    assert.equal(body.requestId, response.headers.get("x-request-id"));
    assert.equal(logs[0].requestId, body.requestId);
    assert.equal(logs[0].failure, "dependency_unavailable");
    assert.doesNotMatch(
      JSON.stringify([body, logs]),
      /password|secret|SELECT|customer_email|card payload/,
    );
  } finally {
    console.log = original;
  }
});

test("handled errors retain their status and share correlation with the completion event", async () => {
  const logs = [];
  const original = console.log;
  console.log = (value) => logs.push(JSON.parse(value));
  try {
    const response = await observed("cart.write", () => {
      reportFailure(
        Object.assign(new Error("private detail"), { code: "57014" }),
      );
      return Response.json(
        { error: "Please retry.", requestId: requestId() },
        { status: 503 },
      );
    })();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].failure, "dependency_timeout");
    assert.equal(
      (await response.json()).requestId,
      response.headers.get("x-request-id"),
    );
  } finally {
    console.log = original;
  }
});

test("logging failure cannot change a committed response, cookies, redirect or retry policy", async () => {
  const original = console.log;
  console.log = () => {
    throw new Error("logging offline");
  };
  try {
    const headers = new Headers({
      Location: "/account/",
      "Retry-After": "30",
      "Cache-Control": "no-store",
    });
    headers.append("Set-Cookie", "session=first; HttpOnly; SameSite=Lax");
    headers.append("Set-Cookie", "profile=second; HttpOnly; SameSite=Lax");
    const response = await observed(
      "auth.signin",
      () => new Response(null, { status: 303, headers }),
    )();
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), "/account/");
    assert.equal(response.headers.get("retry-after"), "30");
    assert.equal(response.headers.getSetCookie().length, 2);
    assert.equal(await response.text(), "");
  } finally {
    console.log = original;
  }
});

test("operation names are static and invalid handler responses fail closed", async () => {
  assert.throws(() =>
    observed("/api/user/private@example.com", () => new Response()),
  );
  const original = console.log;
  console.log = () => {};
  try {
    const response = await observed("health.read", () => undefined)();
    assert.equal(response.status, 503);
  } finally {
    console.log = original;
  }
});

test("failure diagnostics locate the fault without logging messages, details or inputs", async () => {
  const diagnostics = [];
  const logs = [];
  const originalError = console.error;
  const originalLog = console.log;
  console.error = (value) => diagnostics.push(JSON.parse(value));
  console.log = (value) => logs.push(JSON.parse(value));
  try {
    class CatalogueFault extends Error {}
    const failure = Object.assign(
      new CatalogueFault("password=secret\n    at SELECT customer_email"),
      { code: "XX000", detail: "card payload" },
    );
    const response = await observed("payments.verify", async () => {
      throw failure;
    })();
    const { requestId: id } = await response.json();
    assert.equal(diagnostics.length, 1);
    const [event] = diagnostics;
    assert.equal(event.event, "request.failure");
    assert.equal(event.requestId, id);
    assert.equal(event.failure, "unexpected");
    assert.equal(event.errorName, "CatalogueFault");
    assert.equal(event.errorCode, "XX000");
    assert(event.stack.length > 0);
    assert(event.stack.every((frame) => frame.startsWith("at ")));
    assert(event.stack.some((frame) => frame.includes("observability.test")));
    assert.doesNotMatch(
      JSON.stringify(diagnostics),
      /password|secret|SELECT|customer_email|card payload/,
    );
    // The completion event keeps its strict, unchanged shape.
    assert.equal(logs.length, 1);
    assert.equal(logs[0].event, "request.completed");
    assert.equal(logs[0].stack, undefined);
  } finally {
    console.error = originalError;
    console.log = originalLog;
  }
});

test("failure diagnostics reject unsafe names and codes and survive hostile errors", async () => {
  const { failureDiagnostics } =
    await import("../../src/server/observability.js");
  const error = Object.assign(new Error("x"), {
    code: "customer@example.com",
  });
  assert.equal(failureDiagnostics(error).errorCode, undefined);
  assert.deepEqual(failureDiagnostics("plain string"), {
    errorName: "string",
  });
  const hostile = new Error("x");
  Object.defineProperty(hostile, "stack", {
    get() {
      throw new Error("boom");
    },
  });
  assert.deepEqual(failureDiagnostics(hostile), { errorName: "Error" });
});
