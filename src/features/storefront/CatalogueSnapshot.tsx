import type { storefrontCatalogue } from "@/server/commerce/catalogue";

export function CatalogueSnapshot({
  data,
}: {
  data: Awaited<ReturnType<typeof storefrontCatalogue>>;
}) {
  return (
    <script
      type="application/json"
      data-catalogue-snapshot
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
