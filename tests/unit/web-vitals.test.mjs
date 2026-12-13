import assert from "node:assert/strict";
import test from "node:test";
import { tsImport } from "tsx/esm/api";
import { requestSchemas } from "../../src/server/api/contracts.js";

const { readingRoute, readingLimiter, readingEvent } = await tsImport(
  "../../src/server/web-vitals.ts",
  import.meta.url,
);

const reading = {
  route: "/e-invitations/",
  viewport: "mobile",
  network: "4g",
  metrics: [
    {
      name: "LCP",
      value: 2412.6,
      rating: "good",
      id: "v5-1765700000000-1234567890123",
      navigationType: "navigate",
    },
    {
      name: "CLS",
      value: 0.012345,
      rating: "good",
      id: "v5-1765700000001-1234567890123",
      navigationType: "navigate",
    },
  ],
  longTasks: { count: 2, total: 180.4, max: 120.2 },
};

test("page-speed readings accept the browser's shape and reject extras", () => {
  assert(requestSchemas.webVitals.safeParse(reading).success);
  for (const invalid of [
    { ...reading, email: "a@example.com" },
    { ...reading, viewport: "tablet" },
    { ...reading, metrics: Array(6).fill(reading.metrics[0]) },
    {
      ...reading,
      metrics: [{ ...reading.metrics[0], id: "has spaces <script>" }],
    },
    { ...reading, metrics: [{ ...reading.metrics[0], value: -1 }] },
    { ...reading, metrics: [{ ...reading.metrics[0], name: "FID" }] },
    { ...reading, route: "/".repeat(201) },
  ])
    assert(!requestSchemas.webVitals.safeParse(invalid).success);
});

test("logged routes are known pages only, never IDs or query strings", () => {
  assert.equal(readingRoute("/"), "/");
  assert.equal(readingRoute("/studio/?design=7&name=Arun"), "/studio/");
  assert.equal(readingRoute("/cart"), "/cart/");
  assert.equal(readingRoute("/e-invitations/#top"), "/e-invitations/");
  assert.equal(readingRoute("/admin/templates/abc-123/"), "/admin/");
  assert.equal(readingRoute("/orders/order_ABC123/"), "other");
  assert.equal(readingRoute("/a@example.com/"), "other");
});

test("logged events round values and carry only the allowed fields", () => {
  const event = readingEvent({ ...reading, route: "/studio/?design=1" });
  assert.deepEqual(event, {
    event: "web_vitals",
    route: "/studio/",
    viewport: "mobile",
    network: "4g",
    metrics: [
      { ...reading.metrics[0], value: 2413 },
      { ...reading.metrics[1], value: 0.0123 },
    ],
    longTasks: { count: 2, total: 180, max: 120 },
  });
});

test("readings are limited per client, in total and by client count", () => {
  let now = 0;
  const admit = readingLimiter({
    windowMs: 1000,
    perClient: 2,
    total: 5,
    maxClients: 3,
    now: () => now,
  });
  assert(admit("a") && admit("a"));
  assert(!admit("a"));
  assert(admit("b") && admit("c"));
  assert(!admit("d"), "client table full");
  assert(admit("b"));
  assert(!admit("c"), "total reached");
  now = 1000;
  assert(admit("a") && admit("d"), "a new window starts fresh");
});
