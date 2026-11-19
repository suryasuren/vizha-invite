import { contractJSON } from "../../src/server/api/contracts.js";
import { observed } from "../../src/server/observability.js";
import { readRequestBody } from "../../src/server/request-body.js";
import { razorpayClient } from "../../src/server/payments/razorpay.js";
import { paymentFailure } from "../../src/server/payments/failure.js";

// Bundled only by the isolated acceptance rehearsal, never an application route.
const scenarios = {
  healthy: () => contractJSON("session", { user: null }),
  contract: () =>
    contractJSON("session", { user: null, token: "synthetic-private-token" }),
  serialization: () => contractJSON("session", { user: 1n }),
  status: () => contractJSON("session", { user: null }, 201),
  rate: () =>
    contractJSON(
      "error",
      { code: "RATE_LIMITED", error: "Please wait." },
      429,
      { "Retry-After": "3" },
    ),
  body: async () => {
    await readRequestBody(
      {
        headers: new Headers(),
        body: new ReadableStream({}),
        signal: new AbortController().signal,
      },
      16384,
    );
    throw Error("Body deadline did not reject.");
  },
};
const providers = {
  unavailable: () =>
    new Response("synthetic-private-provider", { status: 503 }),
  malformed: () => new Response("{invalid"),
  corrupt: () => new Response(new Uint8Array([0xc3, 0x28])),
  oversized: () => new Response(" ".repeat(1048577)),
  disconnected: () => {
    throw new TypeError("synthetic-private-connection");
  },
  headers: (_url, { signal }) =>
    new Promise((_resolve, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      }),
    ),
  stream: () =>
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(Buffer.from('{"id":'));
        },
      }),
    ),
};

export const failureScenarios = Object.freeze([
  ...Object.keys(scenarios),
  ...Object.keys(providers),
]);

export async function exerciseAPIFailure(scenario) {
  if (!failureScenarios.includes(scenario))
    return new Response(null, { status: 404 });
  return observed("acceptance.api_failure", async () => {
    try {
      if (Object.hasOwn(scenarios, scenario))
        return await scenarios[scenario]();
      let calls = 0;
      const client = razorpayClient(
        { keyId: "rzp_test_fixture", secret: "synthetic-secret" },
        async (...args) => {
          calls++;
          return providers[scenario](...args);
        },
        { timeoutMs: 1000 },
      );
      try {
        await client("orders", { amount: 100 });
      } catch (error) {
        if (calls !== 1) throw Error("Provider write was replayed.");
        throw error;
      }
      throw Error("Provider fault did not reject.");
    } catch (error) {
      return paymentFailure(error);
    }
  })();
}
