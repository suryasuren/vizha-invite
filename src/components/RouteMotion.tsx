"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ViewMotion } from "@/lib/view-motion";

export function RouteMotion() {
  const pathname = usePathname();
  const previous = useRef(pathname);

  useLayoutEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const motion = new ViewMotion();
    motion.enter(document.querySelector("main"), "route");
    return () => motion.dispose();
  }, [pathname]);

  return null;
}
