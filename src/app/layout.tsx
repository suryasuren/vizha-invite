import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PerformanceMonitor } from "@/components/PerformanceMonitor";
import { SiteBody } from "@/components/SiteBody";
import { RouteMotion } from "@/components/RouteMotion";
import "./motion.css";
import "./focus.css";
import "./notifications.css";
import "@/features/personalization/quick-actions.css";
import "@/features/personalization/invitation-dialog.css";
import "@/features/personalization/imported-template.css";

export const metadata: Metadata = {
  title: "Vizha Invites",
  icons: { icon: "/favicon.svg" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FFFFFF",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <SiteBody>
        {children}
        <RouteMotion />
        <PerformanceMonitor />
      </SiteBody>
    </html>
  );
}
