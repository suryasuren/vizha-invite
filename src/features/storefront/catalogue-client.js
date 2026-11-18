import { requestJSON } from "../../lib/browser/http.js";
export async function loadCatalogue(scope) {
  const products = [];
  let page = 1,
    more = true;
  const snapshot = scope.querySelector("[data-catalogue-snapshot]");
  let initial = snapshot ? JSON.parse(snapshot.textContent) : null;
  while (more) {
    const data =
      initial ||
      (await requestJSON(
        scope,
        `/api/storefront/catalogue/?page=${page}`,
        {},
        {
          message:
            "The invitation collection is temporarily unavailable. Please try again.",
        },
      ));
    initial = null;
    if (
      !Array.isArray(data.products) ||
      data.page !== page ||
      (data.hasMore && !data.products.length)
    )
      throw new Error(
        "The invitation collection is temporarily unavailable. Please try again.",
      );
    products.push(...data.products);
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
