import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  recordOperation,
  recentOperationFaults,
  cleanupOperationLogs,
} from "../../src/server/operations/logs.js";
import {
  notifyObservation,
  operationalAlertSender,
} from "../../src/server/operations/alerts.js";
import { observed } from "../../src/server/observability.js";

function memoryStore() {
  const data = new Map();
  let sequence = 0;
  return {
    data,
    async getWithMetadata(key) {
      return structuredClone(data.get(key) || null);
    },
    async setJSON(key, value, condition = {}) {
      const previous = data.get(key);
      if (
        (condition.onlyIfNew && previous) ||
        (condition.onlyIfMatch && previous?.etag !== condition.onlyIfMatch)
      )
        return { modified: false, etag: previous?.etag };
      const etag = String(++sequence);
      data.set(key, { data: structuredClone(value), etag });
      return { modified: true, etag };
    },
    async delete(key) {
      data.delete(key);
    },
    async *list({ prefix, directories = false }) {
      const keys = [...data.keys()]
        .filter((key) => key.startsWith(prefix))
        .sort();
      yield {
        blobs: directories ? [] : keys.map((key) => ({ key })),
        directories: directories
          ? [
              ...new Set(
                keys.map(
                  (key) =>
                    prefix + key.slice(prefix.length).split("/")[0] + "/",
                ),
              ),
            ]
          : [],
      };
    },
  };
}
const event = (patch = {}) => ({
  event: "request.completed",
  requestId: randomUUID(),
  timestamp: new Date().toISOString(),
  operation: "session.read",
  status: 200,
  durationMs: 12,
  outcome: "success",
  ...patch,
});
const failed = (now) => ({
  status: "FAIL",
  observedAt: new Date(now).toISOString(),
  failedChecks: ["credential_lifetimes"],
});
const healthy = (now) => ({
  status: "PASS",
  observedAt: new Date(now).toISOString(),
  failedChecks: [],
});

test("operational logs reject private fields and preserve idempotent correlation", async () => {
  const store = memoryStore(),
    original = event();
  await recordOperation(original, store);
  await recordOperation(original, store);
  assert.equal(store.data.size, 1);
  for (const extra of [
    { cookie: "private" },
    { email: "private@example.com" },
    { body: {} },
    { status: 503 },
    { failure: "private-exception" },
    { requestId: "client-id" },
  ])
    await assert.rejects(recordOperation({ ...original, ...extra }, store));
  assert.equal(store.data.size, 1);
  await recordOperation(
    event({
      status: 503,
      outcome: "error",
      failure: "response_contract_invalid",
    }),
    store,
  );
  assert.deepEqual(await recentOperationFaults(store), {
    count: 1,
    complete: true,
  });
  const broken = {
    setJSON: async (key) => {
      if (key.startsWith("logs/")) throw Error("unavailable");
      return store.setJSON(key, {});
    },
  };
  await assert.rejects(
    recordOperation(event({ status: 503, outcome: "error" }), broken),
    /incomplete/,
  );
  assert.deepEqual(await recentOperationFaults(store), {
    count: 2,
    complete: true,
  });
});

test("log retention deletes only old operational keys and reports bounded backlog", async () => {
  const store = memoryStore(),
    now = Date.now();
  const current = event(),
    old = event({
      timestamp: new Date(now - 9 * 86400000).toISOString(),
      status: 503,
      outcome: "error",
    });
  await recordOperation(current, store);
  await recordOperation(old, store);
  await store.setJSON("monitor/state", { retained: true });
  assert.deepEqual(await cleanupOperationLogs(store, now, 1), {
    removed: 1,
    complete: false,
  });
  assert.deepEqual(await cleanupOperationLogs(store, now, 10), {
    removed: 1,
    complete: true,
  });
  assert.equal(store.data.size, 2);
  assert(store.data.has("monitor/state"));
  assert([...store.data.keys()].some((key) => key.endsWith(current.requestId)));
  await assert.rejects(cleanupOperationLogs(store, now, 0));
});

test("concurrent monitors send one alert and one recovery through conditional leases", async () => {
  const store = memoryStore(),
    sent = [],
    now = Date.now();
  assert.equal(
    (
      await notifyObservation(
        store,
        async (value) => sent.push(value),
        healthy(now),
        { now },
      )
    ).status,
    "UNCHANGED",
  );
  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      notifyObservation(store, async (value) => sent.push(value), failed(now), {
        now,
      }),
    ),
  );
  assert.equal(results.filter((value) => value.status === "SENT").length, 1);
  assert.equal(sent.length, 1);
  await notifyObservation(
    store,
    async (value) => sent.push(value),
    failed(now + 1),
    { now: now + 1 },
  );
  assert.equal(sent.length, 1);
  await notifyObservation(
    store,
    async (value) => sent.push(value),
    healthy(now + 2),
    { now: now + 2 },
  );
  assert.deepEqual(
    sent.map((value) => value.status),
    ["FAIL", "PASS"],
  );
  assert.notEqual(sent[0].id, sent[1].id);
});

test("lost notification acknowledgement retains identity across restart and never resets stale incidents", async () => {
  const store = memoryStore(),
    delivered = new Set(),
    now = Date.now();
  let attempts = 0;
  const send = async (notice) => {
    delivered.add(notice.id);
    if (++attempts === 1) throw Error("lost acknowledgement");
  };
  await assert.rejects(
    notifyObservation(store, send, failed(now), { now }),
    /lost/,
  );
  assert.equal(
    (await notifyObservation(store, send, healthy(now + 1), { now: now + 1 }))
      .status,
    "BUSY",
  );
  assert.equal(
    (
      await notifyObservation(store, send, healthy(now + 61000), {
        now: now + 61000,
      })
    ).status,
    "SENT",
  );
  assert.equal(delivered.size, 1);
  await notifyObservation(store, send, healthy(now + 62000), {
    now: now + 62000,
  });
  assert.equal(delivered.size, 2);
  const stale = memoryStore();
  await assert.rejects(
    notifyObservation(
      stale,
      async () => {
        throw Error("offline");
      },
      failed(now),
      { now },
    ),
  );
  assert.equal(
    (
      await notifyObservation(stale, send, failed(now + 24 * 3600000), {
        now: now + 24 * 3600000,
      })
    ).status,
    "ATTENTION",
  );
  assert.equal(delivered.size, 2);
});

test("alert delivery uses stable provider idempotency and excludes internal data", async () => {
  const requests = [],
    notice = { ...failed(Date.now()), id: randomUUID() };
  const send = operationalAlertSender(
    {
      key: "synthetic-key",
      from: "Ops <ops@example.invalid>",
      recipient: "owner@example.invalid",
    },
    async (url, init) => {
      requests.push({ url, init });
      return Response.json({ id: "accepted-fixture" });
    },
  );
  await send(notice);
  await send(notice);
  assert.equal(
    requests[0].init.headers["Idempotency-Key"],
    requests[1].init.headers["Idempotency-Key"],
  );
  assert(!requests[0].init.body.includes("synthetic-key"));
  await assert.rejects(send({ ...notice, cookie: "private" }));
  const rejected = operationalAlertSender(
    {
      key: "synthetic-key",
      from: "ops@example.invalid",
      recipient: "owner@example.invalid",
    },
    async () => Response.json({ private: "data" }),
  );
  await assert.rejects(rejected(notice), /acknowledgement/);
});

test("an unavailable completion sink cannot change successful API response semantics", async () => {
  const response = await observed(
    "fixture.success",
    async () => Response.json({ ok: true }),
    {
      onComplete: () => {
        throw Error("private sink failure");
      },
    },
  )(new Request("https://example.invalid/"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});

test("operational storage bounds SDK waits, pagination and future network work after cancellation", async () => {
  const { operationsStore } =
    await import("../../src/server/operations/store.js");
  const controller = new AbortController();
  let transport;
  let calls = 0;
  const store = operationsStore({
    signal: controller.signal,
    request: async () => {
      calls++;
      return Response.json({});
    },
    factory: (options) => {
      transport = options.fetch;
      return {
        async get() {
          return new Promise(() => {});
        },
        list() {
          return {
            async *[Symbol.asyncIterator]() {
              await new Promise(() => {});
            },
          };
        },
      };
    },
  });
  const started = performance.now();
  const pending = [
    store.get("monitor/latest"),
    (async () => {
      for await (const page of store.list({ paginate: true }))
        assert.fail(`No page expected: ${typeof page}`);
    })(),
  ];
  setTimeout(() => controller.abort(), 25);
  const results = await Promise.allSettled(pending);
  assert(results.every((result) => result.status === "rejected"));
  assert(performance.now() - started < 1000);
  assert.equal((await transport("https://example.invalid", {})).status, 408);
  assert.equal(calls, 0);
});
