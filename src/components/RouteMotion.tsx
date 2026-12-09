"use client";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ViewMotion } from "@/lib/view-motion";
import { notify } from "@/lib/notifications";
export function RouteMotion() {
  const pathname = usePathname(),
    query = useSearchParams().toString();
  const identity = pathname + "?" + query;
  const previous = useRef(identity),
    [pendingAt, setPendingAt] = useState<string | null>(null);
  const clearPendingLink = useRef<() => void>(() => {});
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => {
    const start = (link?: HTMLAnchorElement) => {
      clearPendingLink.current();
      if (link) {
        const previousBusy = link.getAttribute("aria-busy");
        link.setAttribute("aria-busy", "true");
        link.setAttribute("data-route-pending", "");
        clearPendingLink.current = () => {
          link.removeAttribute("data-route-pending");
          if (previousBusy === null) link.removeAttribute("aria-busy");
          else link.setAttribute("aria-busy", previousBusy);
          clearPendingLink.current = () => {};
        };
      }
      setPendingAt(
        location.pathname +
          "?" +
          new URLSearchParams(location.search).toString(),
      );
      clearTimeout(pendingTimer.current);
      pendingTimer.current = setTimeout(() => {
        clearPendingLink.current();
        setPendingAt(null);
        notify(
          "This page is taking longer to load. You can try the link again.",
          "info",
          "route-loading",
        );
      }, 15000);
    };
    const click = (event: MouseEvent) => {
      if (
        event.button ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const link = (event.target as Element).closest<HTMLAnchorElement>(
        "a[href]",
      );
      if (
        !link ||
        link.target ||
        link.hasAttribute("download") ||
        link.matches(
          "[data-preview],[data-rail-open],[data-info],[data-open],[data-tool]",
        ) ||
        link.getAttribute("href")?.startsWith("#")
      )
        return;
      const url = new URL(link.href);
      if (
        url.origin === location.origin &&
        (url.pathname !== location.pathname || url.search !== location.search)
      )
        start(link);
    };
    const pending = () => start();
    document.addEventListener("click", click);
    window.addEventListener("vizha:route-pending", pending);
    return () => {
      clearTimeout(pendingTimer.current);
      document.removeEventListener("click", click);
      window.removeEventListener("vizha:route-pending", pending);
      clearPendingLink.current();
    };
  }, []);
  useLayoutEffect(() => {
    if (previous.current === identity) return;
    previous.current = identity;
    clearTimeout(pendingTimer.current);
    clearPendingLink.current();
    // The navigation finished. Returning to the source page later (e.g. via
    // Back) must not show the stale pending skeleton again.
    setPendingAt(null);
    const motion = new ViewMotion();
    motion.enter(document.querySelector("main"), "route");
    return () => motion.dispose();
  }, [identity]);
  return pendingAt === identity ? (
    // Keep the outgoing page and navigation usable until the destination is
    // ready. The actual link shimmers in place; there is no unrelated overlay.
    <span className="vz-sr-only" role="status">
      Loading page…
    </span>
  ) : null;
}
