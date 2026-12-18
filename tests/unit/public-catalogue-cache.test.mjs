import assert from "node:assert/strict";
import test from "node:test";
import { tsImport } from "tsx/esm/api";

const { publicStorefrontCatalogue, storefrontSummary } = await tsImport(
  "../../src/server/commerce/catalogue.ts",
  import.meta.url,
);

const row = (name) => ({
  id: "00000000-0000-4000-8000-000000000001",
  legacy_design_id: 1101,
  code: "VI-01-0001",
  name,
  description: "Synthetic design",
  preview_image: "/assets/synthetic.webp",
  template_key: null,
  metadata: { languages: ["ta"] },
  status: "active",
  template_document: null,
  template_revision: null,
  unit_amount: 49900,
  type_code: "digital-e-invitation",
  available: true,
  categories: [],
});

function fakePool(names) {
  const pool = { reads: 0, failing: false };
  pool.query = async () => {
    pool.reads++;
    if (pool.failing)
      throw Object.assign(new Error("connect failed"), { code: "08006" });
    return { rows: [row(names.shift() ?? "Latest")] };
  };
  return pool;
}

async function withClock(run) {
  const original = Date.now;
  const errors = [];
  const originalError = console.error;
  const originalLog = console.log;
  let now = 1_000_000_000_000;
  Date.now = () => now;
  console.error = (line) => errors.push(JSON.parse(line));
  console.log = () => {};
  try {
    await run({ advance: (ms) => (now += ms), errors });
  } finally {
    Date.now = original;
    console.error = originalError;
    console.log = originalLog;
  }
}

test("public catalogue verifies database identity before every database read", async () => {
  await withClock(async ({ advance }) => {
    const pool = fakePool(["First", "Second"]);
    let verified = 0;
    const verify = async () => {
      verified++;
    };
    await publicStorefrontCatalogue(pool, verify);
    assert.equal(verified, 1);
    assert.equal(pool.reads, 1);
    advance(10_000); // fresh: served from memory, no identity query
    await publicStorefrontCatalogue(pool, verify);
    assert.equal(verified, 1);
    assert.equal(pool.reads, 1);
    advance(10 * 60_000); // expired: identity check precedes the read
    const result = await publicStorefrontCatalogue(pool, verify);
    assert.equal(verified, 2);
    assert.equal(pool.reads, 2);
    assert.equal(result.products[0].name, "Second");
  });
});

test("a failed identity check never reads the catalogue", async () => {
  await withClock(async () => {
    const pool = fakePool(["First"]);
    await assert.rejects(
      publicStorefrontCatalogue(pool, async () => {
        throw new Error("Database environment identity mismatch");
      }),
    );
    assert.equal(pool.reads, 0);
  });
});

test("an outage serves the last good catalogue and reports the failure", async () => {
  await withClock(async ({ advance, errors }) => {
    const pool = fakePool(["Cached"]);
    await publicStorefrontCatalogue(pool);
    pool.failing = true;
    advance(60 * 60_000);
    const result = await publicStorefrontCatalogue(pool);
    assert.equal(result.products[0].name, "Cached");
    assert.equal(errors.length, 1);
    assert.equal(errors[0].event, "request.failure");
    assert.equal(errors[0].failure, "dependency_unavailable");
    pool.failing = false; // recovery replaces the stale listing
    const recovered = await publicStorefrontCatalogue(pool);
    assert.equal(recovered.products[0].name, "Latest");
  });
});

test("background refresh failures are reported, not swallowed", async () => {
  await withClock(async ({ advance, errors }) => {
    const pool = fakePool(["Cached"]);
    await publicStorefrontCatalogue(pool);
    pool.failing = true;
    advance(60_000); // stale-while-revalidate window
    const result = await publicStorefrontCatalogue(pool);
    assert.equal(result.products[0].name, "Cached");
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(errors.length, 1);
    assert.equal(errors[0].failure, "dependency_unavailable");
  });
});

test("a cold start or a listing older than a day still fails visibly", async () => {
  await withClock(async ({ advance }) => {
    const cold = fakePool([]);
    cold.failing = true;
    await assert.rejects(publicStorefrontCatalogue(cold), { code: "08006" });
    const old = fakePool(["Ancient"]);
    await publicStorefrontCatalogue(old);
    old.failing = true;
    advance(25 * 60 * 60_000);
    await assert.rejects(publicStorefrontCatalogue(old), { code: "08006" });
  });
});

test("overlapping public summary reads share only the same pool and page, and release on failure", async () => {
  const pool = fakePool(["First", "Second", "Refreshed"]);
  const other = fakePool(["Isolated"]);
  const first = storefrontSummary(pool, 1);
  assert.equal(first, storefrontSummary(pool, 1));
  const [a, b, c] = await Promise.all([
    first,
    storefrontSummary(pool, 2),
    storefrontSummary(other, 1),
  ]);
  assert.deepEqual(
    [a, b, c].map((data) => data.products[0].name),
    ["First", "Second", "Isolated"],
  );
  assert.equal(pool.reads, 2);
  pool.failing = true;
  await assert.rejects(storefrontSummary(pool, 1), { code: "08006" });
  pool.failing = false;
  assert.equal(
    (await storefrontSummary(pool, 1)).products[0].name,
    "Refreshed",
  );
  assert.equal(pool.reads, 4);
});
