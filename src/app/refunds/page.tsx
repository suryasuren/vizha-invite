import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { RefundsView } from "@/features/information/RefundsView";
export const metadata: Metadata = pageMetadata("/refunds/", {
  title: "Returns & refunds · Vizha Invites",
  description:
    "When returns, reprints and refunds apply to Vizha Invites orders.",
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
      <RefundsView />
    </PageSurface>
  );
}
