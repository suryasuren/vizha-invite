import type { Metadata, Viewport } from "next";
import { PageSurface } from "@/components/PageSurface";
import { AccountView } from "@/features/account/AccountView";
export const metadata: Metadata = {
  title: "Your celebration space — Vizha Invites",
  description:
    "Explore the Vizha Invites account preview and your saved invitation designs.",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <PageSurface
      feature="account"
      styles={[
        "/assets/fonts.css",
        "/account/account.css",
        "/assets/storefront.css",
      ]}
    >
      <AccountView />
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#FAF7F2" };
