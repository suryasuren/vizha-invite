import { preload } from "react-dom";
import type { Metadata, Viewport } from "next";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { headers } from "next/headers";
import { bundledStyles } from "@/lib/bundled-styles";
import {
  initialRouteFonts,
  initialRouteStyles,
} from "@/lib/initial-route-styles";
import { PerformanceMonitor } from "@/components/PerformanceMonitor";
import { SiteBody } from "@/components/SiteBody";
import { RouteMotion } from "@/components/RouteMotion";
import "./fonts.generated.css";
import "./motion.css";
import "./focus.css";
import "./loading.css";
import "./site-language.css";
import "./notifications.css";
import "@/features/personalization/quick-actions.css";
import "@/features/personalization/invitation-dialog.css";
import "@/features/personalization/invitation-calendar.css";
import "@/features/personalization/imported-template.css";

export const metadata: Metadata = {
  title: "Vizha Invites",
  icons: {
    icon: {
      url: "/login/vizha-emblem.webp",
      type: "image/webp",
      sizes: "240x240",
    },
  },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FFFFFF",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  const requestHeaders = await headers();
  const pathname = requestHeaders.get("x-vizha-pathname") || "/";
  const fonts = initialRouteFonts(pathname);
  for (const font of fonts)
    if (!font.desktopOnly)
      preload(font.href, { as: "font", type: "font/woff2", crossOrigin: "" });
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {fonts
          .filter((font) => font.desktopOnly)
          .map(({ href }) => (
            <link
              key={href}
              rel="preload"
              as="font"
              type="font/woff2"
              href={href}
              crossOrigin=""
              media="(min-width: 768px)"
            />
          ))}
        {/* Where src/lib/performance.js sends anonymous page-speed readings. */}
        <meta name="vizha-performance-endpoint" content="/api/vitals/" />
        <script
          nonce={requestHeaders.get("x-nonce") || undefined}
          dangerouslySetInnerHTML={{
            __html: 'document.documentElement.classList.add("js")',
          }}
        />
        {bundledStyles(initialRouteStyles(pathname)).map((href) => (
          <link
            key={href}
            rel="stylesheet"
            href={href}
            data-initial-route-style
          />
        ))}
      </head>
      <SiteBody>
        {children}
        <Suspense fallback={null}>
          <RouteMotion />
        </Suspense>
        <PerformanceMonitor />
      </SiteBody>
    </html>
  );
}
