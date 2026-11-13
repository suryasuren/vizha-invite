import initializeNetwork from "@/lib/browser/network.js";
import initializeLocale from "@/lib/browser/language-preferences.js";
import initializeTypography from "@/lib/browser/invitation-typography.js";
import initializePreview from "@/lib/browser/invitation-preview.js";
import initializeDocuments from "@/features/studio/controller/studio-document.js";
import mountStorefront from "@/features/storefront/controller/storefront.js";
import mountLocation from "@/lib/browser/nav-location.js";
import mountSelects from "@/lib/browser/select-enhance.js";

export function initialize(scope) {
  const services = {};
  initializeNetwork(scope, services);
  initializeLocale(scope, services);
  initializeTypography(scope, services);
  initializePreview(scope, services);
  initializeDocuments(scope, services);
  mountStorefront(scope, services);
  mountLocation(scope, services);
  mountSelects(scope, services);
  return services;
}
