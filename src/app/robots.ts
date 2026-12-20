import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { localSearchHost, privatePrefixes } from "@/lib/search-policy.js";
import { siteOrigin } from "@/lib/site-metadata";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (process.env.APP_ENV !== "production") {
    const preview = localSearchHost();
    if (!preview || (await headers()).get("host") !== preview)
      return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: privatePrefixes,
    },
    sitemap: new URL("/sitemap.xml", siteOrigin).href,
  };
}
