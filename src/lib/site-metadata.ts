import type { Metadata } from "next";
import { publicRoutes, searchOrigin } from "./search-policy.js";

export { publicRoutes };
export const siteOrigin = searchOrigin();

export function pageMetadata(path: string, metadata: Metadata): Metadata {
  return publicRoutes.includes(path)
    ? { ...metadata, alternates: { canonical: new URL(path, siteOrigin).href } }
    : metadata;
}
