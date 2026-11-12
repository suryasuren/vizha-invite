import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { PrivacyView } from "@/features/information/PrivacyView";
export const metadata: Metadata = pageMetadata("/privacy/", {
  title: "Privacy policy · Vizha Invites",
  description:
    "What Vizha Invites collects, how we use it and the choices you have.",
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
      <PrivacyView />
    </PageSurface>
  );
}
