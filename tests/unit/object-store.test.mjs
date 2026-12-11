import test from "node:test";
import assert from "node:assert/strict";
import { blobBackend, postgresStore } from "../../src/server/storage/blobs.js";

test("durable object storage follows the host unless chosen explicitly", () => {
  assert.equal(blobBackend({}), "postgres");
  assert.equal(blobBackend({ NETLIFY: "true" }), "netlify");
  assert.equal(
    blobBackend({ NETLIFY: "true", BLOB_STORE: "postgres" }),
    "postgres",
  );
  assert.throws(() => blobBackend({ BLOB_STORE: "memory" }));
});

test("postgres object store validates names, keys and values before querying", async () => {
  let queries = 0;
  const pool = async () => ({
    query: async () => {
      queries++;
      return { rowCount: 1, rows: [] };
    },
  });
  assert.throws(() => postgresStore("Bad Name", pool));
  const store = postgresStore("payments-test-0123456789abcdef", pool);
  await assert.rejects(store.get(""));
  await assert.rejects(store.get("x".repeat(601)));
  await assert.rejects(store.set("key", { not: "a string" }));
  assert.equal(queries, 0);
  assert.deepEqual(await store.set("key", "value", { onlyIfNew: true }), {
    modified: true,
    etag: "",
  });
  assert.equal(queries, 1);
});
