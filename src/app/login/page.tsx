import type { Metadata, Viewport } from "next";
import { PageSurface } from "@/components/PageSurface";
import { LoginView } from "@/features/login/LoginView";
export const metadata: Metadata = {
  title: "Log in — Vizha Invites",
  description:
    "Welcome to Vizha Invites. Invitations for your people, your traditions, and your beautiful beginnings.",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <PageSurface
      feature="login"
      styles={[
        "/assets/fonts.css",
        "/login/login.css",
        "/assets/storefront.css",
      ]}
    >
      <LoginView />
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#FAF7F2" };
