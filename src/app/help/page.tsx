import { pageMetadata } from "@/lib/site-metadata";
import type { Metadata } from "next";
import { PageSurface } from "@/components/PageSurface";
import { HelpView } from "@/features/information/HelpView";
export const metadata: Metadata = pageMetadata("/help/", {
  title: "Questions & answers · Vizha Invites",
  description:
    "Answers about choosing, personalising, saving and sharing Vizha Invites designs.",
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
      <HelpView />
    </PageSurface>
  );
}
