import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { AboutView } from "@/features/information/AboutView";
export const metadata: Metadata = pageMetadata("/about/", {
  title: "About Vizha · Vizha Invites",
  description:
    "Vizha Invites is an invitation boutique with South Indian roots, making original designs in six languages.",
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
      <AboutView />
    </PageSurface>
  );
}
