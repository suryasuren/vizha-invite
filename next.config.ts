import type { NextConfig } from "next";

const config: NextConfig = {
  trailingSlash: true,
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
  poweredByHeader: false,
  devIndicators: false,
  async redirects() {
    return [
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
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https://*.razorpay.com https://*.razorpay.in",
              "font-src 'self' data: blob:",
              `connect-src 'self' https://*.razorpay.com https://*.razorpay.in${process.env.NODE_ENV === "development" ? " ws:" : ""}`,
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
