export async function loadCatalogue(scope) {
  const products = [];
  let page = 1,
    more = true;
  while (more) {
    const response = await scope.fetch(
      `/api/storefront/catalogue/?page=${page}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      },
    );
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.products))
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
