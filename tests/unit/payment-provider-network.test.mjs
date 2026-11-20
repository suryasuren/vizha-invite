import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { razorpayClient } from "../../src/server/payments/razorpay.js";

test("provider transport aborts stalled headers/body and recovers without replaying writes", async () => {
  let mode = "headers";
  let calls = 0;
  const active = new Set();
  const server = createServer((request, response) => {
    calls++;
    request.resume();
    assert.equal(request.method, "POST");
    active.add(response);
    response.on("close", () => active.delete(response));
    if (mode === "headers") return;
    if (mode === "body") {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.write('{"id":');
    } else if (mode === "disconnect") response.destroy();
    else if (mode === "unavailable") {
      response.writeHead(503);
      response.end("private-provider-diagnostics");
    } else {
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end('{"id":"order_recovered"}');
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const client = razorpayClient(
      { keyId: "rzp_test_fixture", secret: "synthetic-secret" },
      (_url, options) => fetch(`${origin}/orders`, options),
      { timeoutMs: 200 },
    );
    for (const fault of ["headers", "body", "disconnect", "unavailable"]) {
      mode = fault;
      const before = calls;
      const started = performance.now();
      await assert.rejects(client("orders", { amount: 100 }), (error) => {
        assert.equal(error.status, 502);
        assert.equal(error.code, "PROVIDER_UNAVAILABLE");
        assert.doesNotMatch(error.message, /private-provider|synthetic-secret/);
        return true;
      });
      assert(performance.now() - started < 2000);
      assert.equal(
        calls,
        before + 1,
        "an uncertain POST must never be retried automatically",
      );
      const deadline = Date.now() + 1000;
      while (active.size && Date.now() < deadline)
        await new Promise((resolve) => setTimeout(resolve, 10));
      assert.equal(
        active.size,
        0,
        "transport must release the stalled connection",
      );
      mode = "healthy";
      assert.deepEqual(await client("orders", { amount: 100 }), {
        id: "order_recovered",
      });
      assert.equal(calls, before + 2);
    }
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
