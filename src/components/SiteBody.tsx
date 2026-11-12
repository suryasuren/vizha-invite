"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const information = new Set([
  "help",
  "about",
  "privacy",
  "shipping",
  "refunds",
  "terms",
]);

export function SiteBody({ children }: { children: ReactNode }) {
  const section = usePathname().split("/")[1];
  const page =
    section === "studio"
      ? undefined
      : section === "e-invitations.html"
        ? "collection"
        : section === "login" || section === "account"
          ? section
          : "home";
  const className =
    section === "studio"
      ? "studio-page"
      : information.has(section)
        ? "ip-standalone"
        : undefined;
  return (
    <body data-page={page} className={className}>
      {children}
    </body>
  );
}
