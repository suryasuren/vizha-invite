import { preload } from "react-dom";
import { responsiveImageProps } from "@/lib/responsive-image.js";
import { backend } from "@/server/runtime";
import { assertDatabaseIdentity } from "@/server/database/pool";
import { publicStorefrontCatalogue } from "@/server/commerce/catalogue";
import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata, Viewport } from "next";
import { PageSurface } from "@/components/PageSurface";
import {
  CatalogueView,
  catalogueOccasion,
} from "@/features/storefront/CatalogueView";
import { CatalogueSnapshot } from "@/features/storefront/CatalogueSnapshot";
import { inOccasion, localizedImage } from "@/features/storefront/cards";
import { requestSiteLanguage } from "@/server/site-language";
export const metadata: Metadata = pageMetadata("/e-invitations/", {
  title: "E-invitations — Vizha Invites",
  description:
    "Wedding and family celebration invitations rooted in South Indian traditions. Explore Vizha Invites designs and language collections for celebrations across India.",
});
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { pool, config } = backend();
  const catalogue = await publicStorefrontCatalogue(pool, () =>
    assertDatabaseIdentity(pool, config),
  );
  const { language } = await requestSiteLanguage();
  const occasion = catalogueOccasion((await searchParams).occasion);
  const first = catalogue.products.find((product) =>
    inOccasion(product, occasion),
  );
  if (first) {
    const image = responsiveImageProps(
      localizedImage(first, language),
      600,
      900,
      "(max-width: 560px) calc(100vw - 48px), (max-width: 999px) 45vw, 280px",
    );
    preload(image.src, {
      as: "image",
      imageSrcSet: image.srcSet,
      imageSizes: image.sizes,
      fetchPriority: "high",
    });
  }
  return (
    <PageSurface
      feature="storefront"
      styles={[
        "/styles.css",
        "/assets/storefront.css",
        "/assets/premium.css",
        "/assets/catalogue-gallery.css",
      ]}
    >
      <CatalogueView
        products={catalogue.products}
        language={language}
        occasion={occasion}
      />
      <CatalogueSnapshot data={catalogue} />
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#F3E9DF" };
