import type { NextConfig } from "next";

const storageProject =
  process.env[
    `${process.env.APP_ENV === "production" ? "PRODUCTION" : "STAGING"}_SUPABASE_PROJECT_REF`
  ] || "";
const storageImageOrigin = /^[a-z]{20}$/.test(storageProject)
  ? ` https://${storageProject}.supabase.co`
  : "";

const config: NextConfig = {
  trailingSlash: true,
  distDir:
    process.env.VIZHA_BACKEND_TEST === "true" ? ".next-backend-test" : ".next",
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  // Keep the Netlify server function under its 250 MB limit: these folders are
  // never read at runtime (public/ is served by the CDN, not the function).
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
      ".next-backend-test/**",
      ".git/**",
      "node_modules/@img/sharp-libvips-darwin*/**",
      "node_modules/playwright/**",
      "node_modules/playwright-core/**",
      "node_modules/lighthouse/**",
      "node_modules/typescript/**",
      "node_modules/eslint*/**",
      "node_modules/@netlify/plugin-nextjs/**",
    ],
  },
  poweredByHeader: false,
  devIndicators: false,
  async redirects() {
    const localRedirects: Awaited<
      ReturnType<NonNullable<NextConfig["redirects"]>>
    > = [];
    // Use one cookie origin in local development. Never redirect authentication
    // POSTs or relax their Origin checks to accept an alternate host.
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
      { source: "/favicon.ico", destination: "/favicon.svg", permanent: true },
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
    return [
      {
        source: "/:path*",
        headers: [
          ...(process.env.APP_ENV !== "production"
            ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
            : []),
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
              "style-src 'self' 'unsafe-inline'",
              `img-src 'self' data: blob: https://*.razorpay.com https://*.razorpay.in${storageImageOrigin}`,
              `font-src 'self' data: blob:${storageImageOrigin}`,
              `connect-src 'self' https://*.razorpay.com https://*.razorpay.in${storageImageOrigin}${process.env.NODE_ENV === "development" ? " ws:" : ""}`,
              "frame-src https://*.razorpay.com https://*.razorpay.in",
              "object-src 'none'",
              "base-uri 'self'",
              "frame-ancestors 'none'",
              "form-action 'self'",
            ].join("; "),
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=()" },
        ],
      },
    ];
  },
};
export default config;
