import type { Metadata } from "next";

export const publicRoutes = [
  "/",
  "/e-invitations.html",
  "/help/",
  "/about/",
  "/privacy/",
  "/shipping/",
  "/refunds/",
  "/terms/",
];
export const siteOrigin = process.env.SITE_URL
  ? new URL(process.env.SITE_URL).origin
  : undefined;

export function pageMetadata(path: string, metadata: Metadata): Metadata {
  return siteOrigin && publicRoutes.includes(path)
    ? { ...metadata, alternates: { canonical: new URL(path, siteOrigin).href } }
    : metadata;
}
