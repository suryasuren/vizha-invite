import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { ShippingView } from "@/features/information/ShippingView";
export const metadata: Metadata = pageMetadata("/shipping/", {
  title: "Shipping & delivery · Vizha Invites",
  description:
    "How Vizha Invites e-invitations and printed cards are delivered.",
});
export default function Page() {
  return (
    <PageSurface
      feature="information"
      styles={[
        "/assets/fonts.css",
        "/styles.css",
        "/assets/storefront.css",
        "/assets/premium.css",
        "/assets/featured-rail.css",
        "/assets/how-it-works.css",
        "/assets/info-pages.css",
      ]}
    >
      <ShippingView />
    </PageSurface>
  );
}
