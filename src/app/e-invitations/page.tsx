import { preload } from "react-dom";
import { responsiveImageProps } from "@/lib/responsive-image.js";
import { initialCatalogue } from "@/features/storefront/cards";
import { readyBackend } from "@/server/runtime";
import { storefrontCatalogue } from "@/server/commerce/catalogue";
import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata, Viewport } from "next";
import { PageSurface } from "@/components/PageSurface";
import { CatalogueView } from "@/features/storefront/CatalogueView";
import { CatalogueSnapshot } from "@/features/storefront/CatalogueSnapshot";
export const metadata: Metadata = pageMetadata("/e-invitations/", {
  title: "E-invitations — Vizha Invites",
  description:
    "Wedding and family celebration invitations rooted in South Indian traditions. Explore Vizha Invites designs and language collections for celebrations across India.",
});
export const dynamic = "force-dynamic";
export default async function Page() {
  const { pool } = await readyBackend();
  const catalogue = await storefrontCatalogue(pool, 1, undefined, false);
  const first = initialCatalogue(catalogue.products)[0];
  if (first) {
    const image = responsiveImageProps(
      first.image,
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
      <CatalogueView products={catalogue.products} />
      <CatalogueSnapshot data={catalogue} />
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#F3E9DF" };
