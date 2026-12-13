import assert from "node:assert/strict";
import test from "node:test";
import { tsImport } from "tsx/esm/api";

const { clientIPProbe, logClientIPProbe } = await tsImport(
  "../../src/server/client-ip-probe.ts",
  import.meta.url,
);
const key = Buffer.alloc(16, 7);
const real = "198.51.100.23";

test("probe classifies entries and links equal values without exposing addresses", () => {
  const result = clientIPProbe(
    new Headers({
      "x-forwarded-for": `203.0.113.7, ${real}, 10.0.0.4`,
      "true-client-ip": real,
      "cf-connecting-ip": "not-an-ip",
      forwarded: `for="[2001:db8::1]";proto=https, for=${real}`,
    }),
    key,
  );
  const [spoofed, client, proxy] = result["x-forwarded-for"];
  assert.equal(spoofed.kind, "sentinel");
  assert.equal(client.kind, "public");
  assert.equal(proxy.kind, "private");
  assert.equal(result["true-client-ip"][0].id, client.id);
  assert.deepEqual(result["cf-connecting-ip"], [{ kind: "invalid" }]);
  assert.equal(result["forwarded"][1].id, client.id);
  assert.equal(result["x-real-ip"], null);
  const text = JSON.stringify(result);
  for (const value of [
    real,
    "203.0.113.7",
    "10.0.0.4",
    "2001:db8",
    "not-an-ip",
  ])
    assert(!text.includes(value), value);
});

test("probe logs only on Staging with the explicit flag", () => {
  const logs = [];
  const original = console.log;
  const env = { ...process.env };
  console.log = (line) => logs.push(line);
  const request = new Request("https://example.com/api/health/", {
    headers: { "true-client-ip": real },
  });
  try {
    for (const [app, flag] of [
      ["production", "true"],
      ["staging", undefined],
      ["staging", "false"],
    ]) {
      process.env.APP_ENV = app;
      if (flag === undefined) delete process.env.VIZHA_CLIENT_IP_PROBE;
      else process.env.VIZHA_CLIENT_IP_PROBE = flag;
      logClientIPProbe(request);
    }
    assert.equal(logs.length, 0);
    process.env.APP_ENV = "staging";
    process.env.VIZHA_CLIENT_IP_PROBE = "true";
    logClientIPProbe(request);
    assert.equal(logs.length, 1);
    const event = JSON.parse(logs[0]);
    assert.equal(event.event, "client_ip.probe");
    assert.equal(event.headers["true-client-ip"][0].kind, "public");
    assert(!logs[0].includes(real));
  } finally {
    console.log = original;
    process.env = env;
  }
});
