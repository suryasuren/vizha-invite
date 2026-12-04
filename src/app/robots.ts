import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site-metadata";

export default function robots(): MetadataRoute.Robots {
  if (process.env.APP_ENV !== "production")
    return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin/", "/api/admin/", "/account/", "/login/", "/studio/"],
    },
    ...(siteOrigin
      ? { sitemap: new URL("/sitemap.xml", siteOrigin).href }
      : {}),
  };
}
