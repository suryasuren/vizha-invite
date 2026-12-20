import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { privatePrefixes, stagingSearchHosts } from "@/lib/search-policy.js";
import { siteOrigin } from "@/lib/site-metadata";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (process.env.APP_ENV !== "production") {
    const host = (await headers()).get("host");
    if (!host || !stagingSearchHosts().includes(host))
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
