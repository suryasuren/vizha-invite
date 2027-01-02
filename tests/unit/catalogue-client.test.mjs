import test from "node:test";
import assert from "node:assert/strict";
import {
  loadCatalogue,
  ensureTemplate,
} from "../../src/features/storefront/catalogue-client.js";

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
  assert.deepEqual(many.requests, [
    "/api/storefront/catalogue/?page=2&summary=true",
  ]);
  const editor = fixture(null, [first]);
  await loadCatalogue(editor);
  assert.deepEqual(editor.requests, [
    "/api/storefront/catalogue/?page=1&summary=true",
  ]);
  const single = fixture(null, [first]);
  await loadCatalogue(single, 1);
  assert.deepEqual(single.requests, ["/api/storefront/catalogue/?design=1"]);
});

test("card browsing excludes video covers from cached and subsequent pages", async () => {
  const video = { id: 2, format: "video-invitation" };
  const scope = fixture(
    { page: 1, products: [video, { id: 1, format: "digital" }], hasMore: true },
    [{ page: 2, products: [{ ...video, id: 3 }, { id: 4 }], hasMore: false }],
  );
  const cards = await loadCatalogue(scope);
  assert.deepEqual(
    cards.products.map((p) => p.id),
    [1, 4],
  );
  assert.deepEqual(cards.featuredIds, [1, 4]);
  assert.deepEqual(cards.homeFeaturedIds, [1, 4]);

  const direct = fixture(null, [
    { page: 1, products: [video], hasMore: false },
  ]);
  const lookup = await loadCatalogue(direct, video.id);
  assert.deepEqual(lookup.products, [product(video)]);
  assert.deepEqual(lookup.homeFeaturedIds, []);
});

test("template reads deduplicate, reject revision drift and bound retained documents", async () => {
  const doc = { layers: [], pages: [] };
  const summary = (id) =>
    product({ id, template: "imported", templateRevision: "v1" });
  let calls = 0,
    drift = false;
  const scope = {
    disposed: false,
    async fetch(url) {
      calls++;
      const id = Number(
        new URL(url, "https://fixture.invalid").searchParams.get("design"),
      );
      return Response.json(
        response({
          page: 1,
          hasMore: false,
          products: [
            {
              ...summary(id),
              templateRevision: drift ? "v2" : "v1",
              templateDocument: doc,
            },
          ],
        }),
      );
    },
  };
  const a = ensureTemplate(scope, summary(1));
  assert.equal(a, ensureTemplate(scope, summary(1)));
  assert.deepEqual((await a).templateDocument, doc);
  await ensureTemplate(scope, summary(1));
  assert.equal(calls, 1);
  for (let id = 2; id <= 5; id++) await ensureTemplate(scope, summary(id));
  await ensureTemplate(scope, summary(1));
  assert.equal(calls, 6);
  drift = true;
  await assert.rejects(ensureTemplate(scope, summary(6)), /has changed/);
  drift = false;
  assert.deepEqual(
    (await ensureTemplate(scope, summary(6))).templateDocument,
    doc,
  );
});

test("a newer design cancels the older read and disposal never populates the template cache", async () => {
  let cleanup;
  const controller = new AbortController();
  const scope = {
    disposed: false,
    signal: controller.signal,
    onDispose(fn) {
      cleanup = fn;
    },
    fetch(url, { signal }) {
      return new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
      });
    },
  };
  const p = product({ template: "imported", templateRevision: "v1" });
  const first = assert.rejects(ensureTemplate(scope, p), {
    name: "AbortError",
  });
  const second = assert.rejects(ensureTemplate(scope, { ...p, id: 2 }), {
    name: "AbortError",
  });
  scope.disposed = true;
  controller.abort();
  cleanup();
  await Promise.all([first, second]);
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

test("initial browse releases the first page immediately and a retry bypasses stale markup", async () => {
  const first = { page: 1, products: [{ id: 1 }], hasMore: true };
  const scope = fixture(first, [
    { page: 1, products: [{ id: 2 }], hasMore: false },
  ]);
  const initial = await loadCatalogue(scope, undefined, {
    firstPageOnly: true,
  });
  assert.equal(initial.products[0].id, 1);
  assert.equal(initial.hasMore, true);
  assert.deepEqual(scope.requests, []);
  const current = await loadCatalogue(scope, undefined, { fresh: true });
  assert.equal(current.products[0].id, 2);
  assert.deepEqual(scope.requests, [
    "/api/storefront/catalogue/?page=1&summary=true",
  ]);
});

test("500 design summaries load without pulling individual template documents", async () => {
  const pages = Array.from({ length: 10 }, (_, i) => ({
    page: i + 1,
    hasMore: i < 9,
    products: Array.from({ length: 50 }, (_, j) => ({
      id: 50 * i + j + 1,
      template: "imported",
      templateRevision: "v1",
    })),
  }));
  const scope = fixture(pages.shift(), pages);
  const data = await loadCatalogue(scope);
  assert.equal(data.products.length, 500);
  assert.equal(scope.requests.length, 9);
  assert(scope.requests.every((request) => request.endsWith("&summary=true")));
  assert(data.products.every((product) => product.templateDocument === null));
});
