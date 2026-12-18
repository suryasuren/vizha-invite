import { createAccountCart } from "../personalization/account-cart";
import { loadCatalogue } from "./catalogue-client";
import initializeNetwork from "@/lib/browser/network.js";
import initializeLocale from "@/lib/browser/language-preferences.js";
import initializeTypography from "@/lib/browser/invitation-typography.js";
import initializePreview from "@/lib/browser/invitation-preview.js";
import initializeDocuments from "@/features/studio/controller/studio-document.js";
import mountStorefront from "@/features/storefront/controller/storefront.js";
import mountLocation from "@/lib/browser/nav-location.js";
import mountSelects from "@/lib/browser/select-enhance.js";
import { initializeCartCount } from "@/lib/browser/cart-count.js";

export async function initialize(scope) {
  const services = {};
  initializeNetwork(scope, services);
  initializeLocale(scope, services);
  initializeTypography(scope, services);
  initializePreview(scope, services);
  initializeDocuments(scope, services);
  services.cart = createAccountCart(scope, services.VizhaStudio.validate);
  initializeCartCount(scope, services.cart);
  const params = new URLSearchParams(location.search);
  const restoring = params.has("edit") || params.has("design");
  // The cart renders from its own authenticated product snapshots. Public
  // browsing, including the header on information pages, can start independently.
  services.catalogue =
    restoring || scope.querySelector("[data-catalogue-snapshot]")
      ? await loadCatalogue(scope, undefined, { firstPageOnly: !restoring })
      : { products: [], hasMore: true };
  if (params.has("edit") || scope.querySelector("#cart-layout"))
    await services.cart.ready;
  if (scope.disposed) return services;
  mountStorefront(scope, services);
  mountLocation(scope, services);
  mountSelects(scope, services);
  return services;
}
