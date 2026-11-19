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
  return (
    <PageSurface
      feature="storefront"
      styles={[
        "/assets/fonts.css",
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
