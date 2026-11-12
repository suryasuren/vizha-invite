import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { TermsView } from "@/features/information/TermsView";
export const metadata: Metadata = pageMetadata("/terms/", {
  title: "Terms & conditions · Vizha Invites",
  description:
    "The terms that apply when you use Vizha Invites or place an order.",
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
      <TermsView />
    </PageSurface>
  );
}
