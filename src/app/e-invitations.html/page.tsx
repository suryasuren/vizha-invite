import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata, Viewport } from "next";
import { PageSurface } from "@/components/PageSurface";
import { CatalogueView } from "@/features/storefront/CatalogueView";
export const metadata: Metadata = pageMetadata("/e-invitations.html", {
  title: "E-invitations — Vizha Invites",
  description:
    "Wedding and family celebration invitations rooted in South Indian traditions. Explore Vizha Invites designs and language collections for celebrations across India.",
});
export default function Page() {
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
      <CatalogueView />
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#F3E9DF" };
