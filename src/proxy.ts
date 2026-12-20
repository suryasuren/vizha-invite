import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { bundledStyles } from "./lib/bundled-styles";
import { initialRouteStyles } from "./lib/initial-route-styles";
import { contentSecurityPolicy } from "./server/content-security.js";

export function proxy(request: NextRequest) {
  const nonce = randomBytes(16).toString("base64");
  const policy = contentSecurityPolicy({
    nonce,
    admin: request.nextUrl.pathname.startsWith("/admin/"),
    development: process.env.NODE_ENV === "development",
    storageProject:
      process.env[
        `${process.env.APP_ENV === "production" ? "PRODUCTION" : "STAGING"}_SUPABASE_PROJECT_REF`
      ] || "",
  });
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("x-vizha-pathname", request.nextUrl.pathname);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  // Start the render-blocking sheet with response headers, before HTML parsing.
  if (request.nextUrl.pathname === "/" && !request.headers.has("rsc")) {
    for (const href of bundledStyles(initialRouteStyles("/"))) {
      response.headers.append("Link", `<${href}>; rel=preload; as=style`);
    }
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!api(?:/|$)|_next(?:/|$)|assets(?:/|$)|.*\\.(?:css|js|map|svg|ico|webp|png|jpe?g|woff2|txt|xml)$).*)",
  ],
};
