import {
  catalogueCardMarkup,
  type Invitation,
  initialCatalogue,
  emptyCatalogueMarkup,
} from "./cards";
export function CatalogueGrid({ products }: { products: Invitation[] }) {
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
          initialCatalogue(products)
            .map((product, index) => catalogueCardMarkup(product, index))
            .join("") || emptyCatalogueMarkup,
      }}
    />
  );
}
