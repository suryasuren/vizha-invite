import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { inspectCertificates } from "../../src/server/operations/certificates.js";
const now = Date.UTC(2026, 10, 19);
function fixture({ days = 30, authorized = true, mode = "healthy" } = {}) {
  const sockets = [];
  const connect = (options) => {
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.minVersion, "TLSv1.2");
    assert.equal(options.servername, options.host);
    const socket = new EventEmitter();
    Object.assign(socket, {
      authorized,
      getPeerCertificate: () => ({
        valid_to: new Date(now + days * 86400000).toUTCString(),
      }),
      getProtocol: () => "TLSv1.3",
      destroy() {
        this.destroyed = true;
      },
    });
    sockets.push(socket);
    queueMicrotask(() => {
      if (mode === "error") socket.emit("error", Error("private-details"));
      else if (mode !== "stall") socket.emit("secureConnect");
    });
    return socket;
  };
  return { connect, sockets };
}
test("certificate monitoring validates trust, deduplicates peers and warns before expiry", async () => {
  for (const [options, expected] of [
    [{}, "PASS"],
    [{ days: 14 }, "FAIL"],
    [{ days: -1 }, "FAIL"],
    [{ authorized: false }, "FAIL"],
  ]) {
    const f = fixture(options);
    const result = await inspectCertificates(
      ["https://app.example.invalid", "https://app.example.invalid"],
      { now, connect: f.connect },
    );
    assert.equal(result.status, expected);
    assert.equal(result.checks.length, 1);
    assert(f.sockets.every((socket) => socket.destroyed));
  }
});
test("certificate failures and stalled inspection fail closed without private diagnostics", async () => {
  for (const mode of ["error", "stall"]) {
    const f = fixture({ mode });
    const result = await inspectCertificates(["https://app.example.invalid"], {
      now,
      connect: f.connect,
      timeoutMs: 20,
    });
    assert.equal(result.status, "FAIL");
    assert(!JSON.stringify(result).includes("private-details"));
    assert(f.sockets[0].destroyed);
  }
});
test("certificate inspection cancellation closes in-flight sockets and skips pre-cancelled work", async () => {
  const f = fixture({ mode: "stall" }),
    controller = new AbortController();
  const pending = inspectCertificates(["https://app.example.invalid"], {
    now,
    connect: f.connect,
    signal: controller.signal,
  });
  controller.abort();
  assert.equal((await pending).status, "FAIL");
  assert(f.sockets[0].destroyed);
  await inspectCertificates(["https://app.example.invalid"], {
    now,
    connect: () => assert.fail("No connection after abort"),
    signal: controller.signal,
  });
});
test("certificate inspection rejects credentials, paths and invalid budgets", async () => {
  for (const origin of [
    "http://app.invalid",
    "https://a:b@app.invalid",
    "https://app.invalid/path",
    "https://app.invalid:8443",
    "https://app.invalid/?private=value",
  ])
    await assert.rejects(
      inspectCertificates([origin], { connect: () => assert.fail() }),
    );
  await assert.rejects(inspectCertificates([]));
  await assert.rejects(
    inspectCertificates(["https://app.invalid"], { timeoutMs: 6000 }),
  );
});
