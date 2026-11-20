import { createAccountCart } from "../personalization/account-cart";
import { loadCatalogue } from "../storefront/catalogue-client";
import initializeNetwork from "@/lib/browser/network.js";
import initializeTypography from "@/lib/browser/invitation-typography.js";
import initializePreview from "@/lib/browser/invitation-preview.js";
import initializeDOM from "@/features/studio/controller/studio-dom.js";
import initializeInspectorControls from "@/features/studio/controller/studio-inspector-controls.js";
import initializeInspector from "@/features/studio/controller/studio-inspector.js";
import initializeDocuments from "@/features/studio/controller/studio-document.js";
import initializeQR from "@/features/studio/controller/studio-qr.js";
import initializeTools from "@/features/studio/controller/studio-tools.js";
import initializeExport from "@/features/studio/controller/studio-export.js";
import initializeArtwork from "@/features/studio/controller/studio-artwork.js";
import initializeText from "@/features/studio/controller/studio-text.js";
import initializeAdvanced from "@/features/studio/controller/studio-advanced.js";
import mountStudio from "@/features/studio/controller/studio.js";
import qrcode from "./vendor/qrcode-generator.cjs";

export async function initialize(scope, catalogue) {
  const services = { qrcode };
  initializeNetwork(scope, services);
  initializeTypography(scope, services);
  initializePreview(scope, services);
  initializeDOM(scope, services);
  initializeInspectorControls(scope, services);
  initializeInspector(scope, services);
  initializeDocuments(scope, services);
  initializeQR(scope, services);
  initializeTools(scope, services);
  initializeExport(scope, services);
  initializeArtwork(scope, services);
  initializeText(scope, services);
  initializeAdvanced(scope, services);
  services.cart = createAccountCart(scope, services.VizhaStudio.validate);
  const design = Number(
    new URLSearchParams(location.search).get("design") || "1101",
  );
  services.catalogue =
    catalogue ||
    (Number.isSafeInteger(design) && design > 0 && design <= 2147483647
      ? await loadCatalogue(scope, design)
      : { products: [], featuredIds: [], homeFeaturedIds: [] });
  await services.cart.ready;
  if (scope.disposed) return;
  await mountStudio(scope, services);
}
