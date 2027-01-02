import { requestJSON } from "../../lib/browser/http.js";
import { validateAPIResponse } from "../../lib/browser/api-contracts.generated.js";
export async function loadCatalogue(
  scope,
  design,
  { firstPageOnly = false, fresh = false } = {},
) {
  const products = [];
  const ids = new Set();
  const featuredIds = [];
  const deadline = performance.now() + 30000;
  const message =
    "The invitation collection is temporarily unavailable. Please try again.";
  let bytes = 0;
  let page = 1,
    more = true;
  const snapshot = !fresh && scope.querySelector("[data-catalogue-snapshot]");
  let initial = snapshot ? JSON.parse(snapshot.textContent) : null;
  while (more) {
    if (scope.disposed)
      return { products: [], featuredIds: [], homeFeaturedIds: [] };
    const remaining = Math.floor(deadline - performance.now());
    if (page > 50 || remaining < 1) throw new Error(message);
    const data =
      initial ||
      (await requestJSON(
        scope,
        design === undefined
          ? `/api/storefront/catalogue/?page=${page}&summary=true`
          : `/api/storefront/catalogue/?design=${design}`,
        {},
        {
          message,
          timeoutMs: Math.min(15000, remaining),
        },
      ));
    const fromSnapshot = Boolean(initial);
    initial = null;
    bytes += new TextEncoder().encode(JSON.stringify(data)).byteLength;
    if (
      !data ||
      (fromSnapshot &&
        !validateAPIResponse("/api/storefront/catalogue/", "GET", data)) ||
      !Array.isArray(data.products) ||
      data.page !== page ||
      typeof data.hasMore !== "boolean" ||
      data.products.length > 50 ||
      ids.size + data.products.length > 1000 ||
      bytes > 32 * 1024 * 1024 ||
      (data.hasMore && !data.products.length)
    )
      throw new Error(
        "The invitation collection is temporarily unavailable. Please try again.",
      );
    for (const product of data.products) {
      if (
        !Number.isSafeInteger(product?.id) ||
        product.id < 1 ||
        ids.has(product.id)
      )
        throw new Error(message);
      ids.add(product.id);
      // Older snapshots can contain video covers alongside editable cards.
      const isCard = product.format.toLowerCase() === "digital";
      if (isCard) featuredIds.push(product.id);
      if (isCard || design !== undefined) products.push(product);
    }
    if (firstPageOnly && data.hasMore) return { products, hasMore: true };
    more = data.hasMore === true;
    page++;
    if (scope.disposed)
      return { products: [], featuredIds: [], homeFeaturedIds: [] };
  }
  return {
    products,
    featuredIds,
    homeFeaturedIds: featuredIds,
  };
}

const templateLoads = new WeakMap();
export function cancelTemplateLoad(scope) {
  templateLoads.get(scope)?.pending?.controller.abort();
}
export function ensureTemplate(scope, product, lane = scope) {
  let state = templateLoads.get(lane);
  if (!state) {
    state = { cache: new Map(), pending: null };
    templateLoads.set(lane, state);
    scope.onDispose?.(() => {
      state.pending?.controller.abort();
      state.cache.clear();
    });
  }
  const key = `${product?.id}:${product?.templateRevision}`;
  if (state.pending && state.pending.key !== key)
    state.pending.controller.abort();
  if (!product?.template || product.templateDocument)
    return Promise.resolve(product);
  if (state.cache.has(key))
    return Promise.resolve({
      ...product,
      templateDocument: state.cache.get(key),
    });
  if (state.pending?.key === key && !state.pending.controller.signal.aborted)
    return state.pending.promise;
  const controller = new AbortController();
  const pending = { key, controller };
  pending.promise = requestJSON(
    scope,
    `/api/storefront/catalogue/?design=${product.id}`,
    { signal: controller.signal },
    {
      maxBytes: 4 * 1024 * 1024,
      message: "This invitation template is unavailable. Please try again.",
    },
  )
    .then((data) => {
      if (scope.disposed || controller.signal.aborted)
        throw new DOMException("Page closed", "AbortError");
      const full = data.products[0];
      if (
        data.products.length !== 1 ||
        data.hasMore ||
        full.id !== product.id ||
        full.templateRevision !== product.templateRevision ||
        !full.templateDocument?.layers ||
        !Array.isArray(full.templateDocument.pages)
      )
        throw Error(
          "This invitation has changed. Refresh the collection and try again.",
        );
      state.cache.set(key, full.templateDocument);
      while (state.cache.size > 4)
        state.cache.delete(state.cache.keys().next().value);
      return { ...product, templateDocument: full.templateDocument };
    })
    .finally(() => {
      if (state.pending === pending) state.pending = null;
    });
  state.pending = pending;
  return pending.promise;
}

export function assetURL(value) {
  if (typeof value !== "string") return "";
  return /^https:\/\//.test(value) ? value : "/" + value.replace(/^\/+/, "");
}
