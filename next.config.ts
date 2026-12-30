import type { NextConfig } from "next";
import { PHASE_PRODUCTION_SERVER } from "next/constants";
import { contentSecurityPolicy } from "./src/server/content-security.js";
import {
  stagingSearchHosts,
  privatePrefixes,
  publicRoutes,
} from "./src/lib/search-policy.js";

const storageProject =
  process.env[
    `${process.env.APP_ENV === "production" ? "PRODUCTION" : "STAGING"}_SUPABASE_PROJECT_REF`
  ] || "";

const config: NextConfig = {
  trailingSlash: true,
  images: {
    localPatterns: [{ pathname: "/assets/**", search: "" }],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "assets.vizhainvites.com",
        pathname: "/catalogue/preview-v1/**",
        search: "",
      },
      ...(storageProject
        ? [
            {
              protocol: "https",
              hostname: `${storageProject}.supabase.co`,
              pathname:
                "/storage/v1/object/public/catalogue-assets-public/products/**",
              search: "",
            } as const,
          ]
        : []),
    ],
    maximumRedirects: 0,
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1440, 1920, 2048, 3840],
  },
  distDir:
    process.env.VIZHA_BACKEND_TEST === "true"
      ? process.env.VIZHA_QUALITY_TEST === "true"
        ? ".next-quality-test"
        : ".next-backend-test"
      : ".next",
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: [
    "pdfkit",
    "@cloudrumbles/indic-transliterate",
    "onnxruntime-node",
  ],
  outputFileTracingIncludes: {
    "/api/transliterate": [
      "./node_modules/@cloudrumbles/indic-transliterate/models/**/*",
      "./node_modules/onnxruntime-node/dist/**/*",
      "./node_modules/onnxruntime-node/lib/**/*",
      "./node_modules/onnxruntime-node/bin/napi-v6/linux/x64/**/*",
      "./node_modules/onnxruntime-common/**/*",
    ],
    "/api/admin/templates/*/complete": [
      "./src/server/admin/validate-psd.mjs",
      "./node_modules/ag-psd/**/*",
      "./node_modules/pako/**/*",
      "./node_modules/base64-js/**/*",
    ],
    "/api/admin/templates/*/prepare": [
      "./src/server/admin/convert-psd.mjs",
      "./src/server/admin/psd-fonts.json",
      "./node_modules/ag-psd/**/*",
      "./node_modules/pako/**/*",
      "./node_modules/base64-js/**/*",
      "./node_modules/sharp/**/*",
      "./node_modules/@img/**/*",
    ],
    "/downloads/invoices/*": [
      "./src/server/commerce/invoice-fonts/**/*",
      "./src/server/commerce/vizha-p7-emblem.png",
    ],
  },
  outputFileTracingExcludes: {
    "*": [
      "design-assets/**",
      "public/**",
      "tests/**",
      "docs/**",
      "research/**",
      "performance-results/**",
      "ui-checks/**",
      ".taste-skill/**",
      ".payment-data/**",
      ".local/**",
      ".next-backend-test/**",
      ".next-quality-test/**",
      ".git/**",
      "node_modules/@img/sharp-libvips-darwin*/**",
      "node_modules/playwright/**",
      "node_modules/playwright-core/**",
      "node_modules/lighthouse/**",
      "node_modules/typescript/**",
      "node_modules/eslint*/**",
    ],
  },
  poweredByHeader: false,
  devIndicators: false,
  async redirects() {
    const localRedirects: Awaited<
      ReturnType<NonNullable<NextConfig["redirects"]>>
    > = [];
    if (
      process.env.NODE_ENV === "development" &&
      (process.env.APP_ENV || "staging") === "staging"
    ) {
      const origin = new URL(
        process.env.STAGING_APP_ORIGIN || "http://127.0.0.1:5173",
      );
      if (
        ["localhost", "127.0.0.1"].includes(origin.hostname) &&
        ["http:", "https:"].includes(origin.protocol)
      ) {
        const alias =
          origin.hostname === "localhost" ? "127.0.0.1" : "localhost";
        const host = alias + (origin.port ? `:${origin.port}` : "");
        localRedirects.push({
          source: "/:path((?!api(?:/|$)|_next(?:/|$)).*)",
          destination: `${origin.origin}/:path`,
          permanent: false,
          has: [
            { type: "header", key: "host", value: host.replaceAll(".", "\\.") },
          ],
        });
      }
    }
    return [
      ...localRedirects,
      {
        source: "/favicon.ico",
        destination: "/login/vizha-emblem.webp",
        permanent: true,
      },
      { source: "/index.html", destination: "/", permanent: true },
      {
        source: "/e-invitations.html",
        destination: "/e-invitations/",
        permanent: true,
      },
      { source: "/printing", destination: "/shipping/", permanent: true },
    ];
  },
  async headers() {
    const hosts = stagingSearchHosts();
    const noIndex = { key: "X-Robots-Tag", value: "noindex, nofollow" };
    return [
      {
        source: "/:path*",
        headers: [
          ...(process.env.APP_ENV !== "production" ? [noIndex] : []),
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy({ storageProject }),
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=()" },
        ],
      },
      ...["style-bundles", "optimized"].map((directory) => ({
        source: `/assets/${directory}/:path*`,
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      })),
      ...privatePrefixes.map((prefix) => ({
        source: `${prefix}:path*`,
        headers: [noIndex],
      })),
      ...hosts.flatMap((host) =>
        publicRoutes.map((source) => ({
          source,
          has: [
            {
              type: "header" as const,
              key: "host",
              value: host.replaceAll(".", "\\."),
            },
          ],
          headers: [{ key: "X-Robots-Tag", value: "index, follow" }],
        })),
      ),
      {
        source: "/api/admin/templates/:id/preview/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy({ storageProject }).replace(
              "frame-ancestors 'none'",
              "frame-ancestors 'self'",
            ),
          },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
      {
        source: "/downloads/invitations/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "private, no-store" },
        ],
      },
    ];
  },
};
export default async function nextConfig(phase: string) {
  if (phase !== PHASE_PRODUCTION_SERVER) {
    const { buildStyleBundles } =
      await import("./scripts/assets/style-bundles.mjs");
    const { buildStorefrontAssets } =
      await import("./scripts/assets/storefront-assets.mjs");
    await Promise.all([buildStyleBundles(), buildStorefrontAssets()]);
  }
  return config;
}
