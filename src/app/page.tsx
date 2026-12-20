import { backend } from "@/server/runtime";
import { assertDatabaseIdentity } from "@/server/database/pool";
import { publicStorefrontCatalogue } from "@/server/commerce/catalogue";
import { pageMetadata, siteOrigin } from "@/lib/site-metadata";
import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { HomeView } from "@/features/storefront/HomeView";
import { CatalogueSnapshot } from "@/features/storefront/CatalogueSnapshot";
export const metadata: Metadata = pageMetadata("/", {
  title: "Vizha Invites — Your celebration. Beautifully invited.",
  description:
    "Wedding and family celebration invitations rooted in South Indian traditions. Explore Vizha Invites designs and language collections for celebrations across India.",
});
export const dynamic = "force-dynamic";
const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${siteOrigin}/#website`,
  name: "Vizha Invites",
  url: `${siteOrigin}/`,
  publisher: {
    "@type": "Organization",
    "@id": `${siteOrigin}/#organization`,
    name: "Vizha Invites",
    url: `${siteOrigin}/`,
    logo: `${siteOrigin}/assets/vizha-p7-emblem.png`,
  },
};

export default async function Page() {
  const { pool, config } = backend();
  const catalogue = await publicStorefrontCatalogue(pool, () =>
    assertDatabaseIdentity(pool, config),
  );
  return (
    <>
      <PageSurface
        feature="storefront"
        styles={[
          "/styles.css",
          "/assets/storefront.css",
          "/assets/premium.css",
          "/assets/featured-rail.css",
          "/assets/how-it-works.css",
          "/assets/hero-invitation-formats.css",
        ]}
      >
        <HomeView products={catalogue.products} />
        <CatalogueSnapshot data={catalogue} />
      </PageSurface>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(website).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
