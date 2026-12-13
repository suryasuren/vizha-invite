import {
  catalogueCardMarkup,
  type Invitation,
  emptyCatalogueMarkup,
} from "./cards";

// Same markup the storefront controller shows for an occasion with no designs
// yet, so its first render leaves the server's grid in place.
function upcomingMarkup({ label, total }: { label: string; total: number }) {
  return `<div class="empty-state"><h3>${label} designs are on their way.</h3><p>Meanwhile, explore our other invitations.</p><button class="button button-outline" data-reset>Browse all ${total} designs</button></div>`;
}

export function CatalogueGrid({
  products,
  language,
  tab = "tab-all",
  empty,
}: {
  products: Invitation[];
  language?: string;
  tab?: string;
  empty?: { label: string; total: number };
}) {
  return (
    <div
      className="product-grid"
      id="product-grid"
      role="tabpanel"
      aria-labelledby={tab}
      tabIndex={0}
      dangerouslySetInnerHTML={{
        __html:
          products
            .map((product, index) =>
              catalogueCardMarkup(product, index, language),
            )
            .join("") || (empty ? upcomingMarkup(empty) : emptyCatalogueMarkup),
      }}
    />
  );
}
