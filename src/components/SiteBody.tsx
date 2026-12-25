"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { isAdminLogin } from "@/lib/login-destination.js";

const information = new Set([
  "help",
  "about",
  "privacy",
  "shipping",
  "refunds",
  "terms",
]);

export function SiteBody({ children }: { children: ReactNode }) {
  useEffect(() => {
    const events = new AbortController();
    const options = { capture: true, signal: events.signal };
    document.addEventListener(
      "pointerdown",
      () => {
        document.documentElement.dataset.focusInput = "pointer";
      },
      options,
    );
    document.addEventListener(
      "keydown",
      (event) => {
        const editing =
          event.target instanceof Element &&
          event.target.closest("input,textarea,[contenteditable=true]");
        if (
          event.key === "Tab" ||
          (!editing &&
            [
              "ArrowUp",
              "ArrowDown",
              "ArrowLeft",
              "ArrowRight",
              "Home",
              "End",
              "Enter",
              " ",
            ].includes(event.key))
        ) {
          document.documentElement.dataset.focusInput = "keyboard";
        }
      },
      options,
    );
    return () => events.abort();
  }, []);
  const pathname = usePathname();
  const section = isAdminLogin(pathname) ? "login" : pathname.split("/")[1];
  const page =
    section === "admin"
      ? "admin"
      : section === "studio"
        ? undefined
        : section === "e-invitations" || section === "video-invitations"
          ? "collection"
          : section === "login" || section === "account" || section === "cart"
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
