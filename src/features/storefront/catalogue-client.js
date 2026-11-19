import { requestJSON } from "../../lib/browser/http.js";
import { validateAPIResponse } from "../../lib/browser/api-contracts.generated.js";
export async function loadCatalogue(scope) {
  const products = [];
  const ids = new Set();
  const deadline = performance.now() + 30000;
  const message =
    "The invitation collection is temporarily unavailable. Please try again.";
  let bytes = 0;
  let page = 1,
    more = true;
  const snapshot = scope.querySelector("[data-catalogue-snapshot]");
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
        `/api/storefront/catalogue/?page=${page}`,
        {},
        {
          message,
          timeoutMs: Math.min(15000, remaining),
        },
      ));
    initial = null;
    bytes += new TextEncoder().encode(JSON.stringify(data)).byteLength;
    if (
      !data ||
      !validateAPIResponse("/api/storefront/catalogue/", "GET", data) ||
      !Array.isArray(data.products) ||
      data.page !== page ||
      typeof data.hasMore !== "boolean" ||
      data.products.length > 50 ||
      products.length + data.products.length > 1000 ||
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
      products.push(product);
    }
    more = data.hasMore === true;
    page++;
    if (scope.disposed)
      return { products: [], featuredIds: [], homeFeaturedIds: [] };
  }
  return {
    products,
    featuredIds: products.map((p) => p.id),
    homeFeaturedIds: products.map((p) => p.id),
  };
}

export function assetURL(value) {
  if (typeof value !== "string") return "";
  return /^https:\/\//.test(value) ? value : "/" + value.replace(/^\/+/, "");
}
