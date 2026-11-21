"use client";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ViewMotion } from "@/lib/view-motion";
import { LoadingSkeleton } from "./LoadingSkeleton";
export function RouteMotion() {
  const pathname = usePathname(),
    query = useSearchParams().toString();
  const identity = pathname + "?" + query;
  const previous = useRef(identity),
    [pendingAt, setPendingAt] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const start = () => {
      setPendingAt(
        location.pathname +
          "?" +
          new URLSearchParams(location.search).toString(),
      );
      clearTimeout(timer);
      timer = setTimeout(() => setPendingAt(null), 15000);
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
        start();
    };
    document.addEventListener("click", click);
    window.addEventListener("vizha:route-pending", start);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("click", click);
      window.removeEventListener("vizha:route-pending", start);
    };
  }, []);
  useLayoutEffect(() => {
    if (previous.current === identity) return;
    previous.current = identity;
    // The navigation finished. Returning to the source page later (e.g. via
    // Back) must not show the stale pending skeleton again.
    setPendingAt(null);
    const motion = new ViewMotion();
    motion.enter(document.querySelector("main"), "route");
    return () => motion.dispose();
  }, [identity]);
  return pendingAt === identity ? (
    <div className="vz-route-loading">
      <LoadingSkeleton kind="page" label="Loading page…" />
    </div>
  ) : null;
}
