import type { MetadataRoute } from "next";
import { publicRoutes, siteOrigin } from "@/lib/site-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  return siteOrigin
    ? publicRoutes.map((path) => ({ url: new URL(path, siteOrigin).href }))
    : [];
}
