import test from "node:test";
import assert from "node:assert/strict";
import { loadCatalogue } from "../../src/features/storefront/catalogue-client.js";

function fixture(initial, pages = []) {
  const requests = [];
  return {
    requests,
    disposed: false,
    querySelector: () =>
      initial ? { textContent: JSON.stringify(initial) } : null,
    async fetch(url) {
      requests.push(url);
      assert(pages.length, "Unexpected catalogue request");
      const data = pages.shift();
      return Response.json(data);
    },
  };
}

test("catalogue reuses the server snapshot and fetches only subsequent pages", async () => {
  const first = { page: 1, products: [{ id: 1 }], hasMore: false };
  const one = fixture(first);
  assert.deepEqual((await loadCatalogue(one)).products, first.products);
  assert.deepEqual(one.requests, []);
  const many = fixture({ ...first, hasMore: true }, [
    { page: 2, products: [{ id: 2 }], hasMore: false },
  ]);
  assert.deepEqual((await loadCatalogue(many)).featuredIds, [1, 2]);
  assert.deepEqual(many.requests, ["/api/storefront/catalogue/?page=2"]);
  const editor = fixture(null, [first]);
  await loadCatalogue(editor);
  assert.deepEqual(editor.requests, ["/api/storefront/catalogue/?page=1"]);
});

test("catalogue refuses repeated or empty continuation pages and stops on disposal", async () => {
  for (const invalid of [
    { page: 2, products: [], hasMore: false },
    { page: 1, products: [], hasMore: true },
  ])
    await assert.rejects(
      loadCatalogue(fixture(invalid)),
      /temporarily unavailable/,
    );
  const disposed = fixture({ page: 1, products: [{ id: 1 }], hasMore: true });
  disposed.disposed = true;
  assert.deepEqual((await loadCatalogue(disposed)).products, []);
  assert.deepEqual(disposed.requests, []);
});
