import {
  catalogueCardMarkup,
  initialCatalogue,
  emptyCatalogueMarkup,
} from "./cards";
export function CatalogueGrid() {
  // The controller owns this interactive island; SSR and filtering share the same escaped renderer.
  return (
    <div
      className="product-grid"
      id="product-grid"
      role="tabpanel"
      aria-labelledby="tab-all"
      tabIndex={0}
      dangerouslySetInnerHTML={{
        __html:
          initialCatalogue()
            .map((product, index) => catalogueCardMarkup(product, index))
            .join("") || emptyCatalogueMarkup,
      }}
    />
  );
}
