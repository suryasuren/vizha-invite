import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site-metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/account/", "/login/", "/studio/"],
    },
    ...(siteOrigin
      ? { sitemap: new URL("/sitemap.xml", siteOrigin).href }
      : {}),
  };
}
