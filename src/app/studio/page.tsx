import type { Metadata, Viewport } from "next";
import { PageSurface } from "@/components/PageSurface";
import { StudioView } from "@/features/studio/StudioView";
export const metadata: Metadata = {
  title: "Invitation studio — Vizha Invites",
  description: "",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <PageSurface
      feature="studio"
      styles={[
        "/assets/fonts.css",
        "/styles.css",
        "/assets/storefront.css",
        "/assets/studio.css",
        "/assets/studio-advanced.css",
        "/assets/studio-inspector.css",
      ]}
    >
      <StudioView />
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#f6f1ed" };
