import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PerformanceMonitor } from "@/components/PerformanceMonitor";
import { SiteBody } from "@/components/SiteBody";
import { RouteMotion } from "@/components/RouteMotion";
import "./motion.css";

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
