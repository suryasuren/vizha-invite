import {
  catalogueCardMarkup,
  type Invitation,
  emptyCatalogueMarkup,
} from "./cards";
export function CatalogueGrid({
  products,
  language,
}: {
  products: Invitation[];
  language?: string;
}) {
  return (
    <div
      className="product-grid"
      id="product-grid"
      role="tabpanel"
      aria-labelledby="tab-all"
      tabIndex={0}
      dangerouslySetInnerHTML={{
        __html:
          products
            .map((product, index) =>
              catalogueCardMarkup(product, index, language),
            )
            .join("") || emptyCatalogueMarkup,
      }}
    />
  );
}
