import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { HomeView } from "@/features/storefront/HomeView";
export const metadata: Metadata = pageMetadata("/", {
  title: "Vizha Invites — Your celebration. Beautifully invited.",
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
        "/assets/featured-rail.css",
        "/assets/how-it-works.css",
        "/assets/hero-invitation-formats.css",
      ]}
    >
      <HomeView />
    </PageSurface>
  );
}
