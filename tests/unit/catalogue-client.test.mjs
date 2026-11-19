import test from "node:test";
import assert from "node:assert/strict";
import { loadCatalogue } from "../../src/features/storefront/catalogue-client.js";

const product = (value) => ({
  id: 1,
  catalogProductId: "01234567-89ab-4cde-8f01-234567890abc",
  code: "VI-01-0001",
  name: "Invitation",
  description: "",
  image: "/assets/cover.webp",
  categories: [],
  price: 1,
  unitAmount: 100,
  format: "Digital",
  language: "ta",
  languageLabel: "Tamil",
  languages: ["ta"],
  template: null,
  templateDocument: null,
  templateRevision: null,
  pageCount: 1,
  collection: "",
  searchTerms: "",
  status: "active",
  available: true,
  url: "/studio/",
  ...value,
});
const response = (value) => ({
  featuredIds: [],
  homeFeaturedIds: [],
  ...value,
  products: value.products.map(product),
});
function fixture(initial, pages = []) {
  const requests = [];
  return {
    requests,
    disposed: false,
    querySelector: () =>
      initial ? { textContent: JSON.stringify(response(initial)) } : null,
    async fetch(url) {
      requests.push(url);
      assert(pages.length, "Unexpected catalogue request");
      const data = pages.shift();
      return Response.json(response(data));
    },
  };
}

test("catalogue reuses the server snapshot and fetches only subsequent pages", async () => {
  const first = { page: 1, products: [{ id: 1 }], hasMore: false };
  const one = fixture(first);
  assert.deepEqual(
    (await loadCatalogue(one)).products,
    first.products.map(product),
  );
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

test("catalogue rejects duplicate products, malformed continuations and unbounded page chains", async () => {
  for (const invalid of [
    { page: 1, products: [{ id: 1 }, { id: 1 }], hasMore: false },
    { page: 1, products: [{ id: "1" }], hasMore: false },
    { page: 1, products: [], hasMore: "false" },
    {
      page: 1,
      products: Array.from({ length: 51 }, (_, i) => ({ id: i + 1 })),
      hasMore: false,
    },
  ])
    await assert.rejects(
      loadCatalogue(fixture(invalid)),
      /temporarily unavailable/,
    );
  await assert.rejects(
    loadCatalogue(
      fixture({ page: 1, products: [{ id: 1 }], hasMore: true }, [
        { page: 2, products: [{ id: 1 }], hasMore: false },
      ]),
    ),
    /temporarily unavailable/,
  );
  const endless = fixture(
    null,
    Array.from({ length: 51 }, (_, i) => ({
      page: i + 1,
      products: [{ id: i + 1 }],
      hasMore: true,
    })),
  );
  await assert.rejects(loadCatalogue(endless), /temporarily unavailable/);
  assert.equal(endless.requests.length, 50);
});
