"use client";
import { useEffect } from "react";
import { afterInitialPaint } from "@/lib/after-initial-paint";

export function PerformanceMonitor() {
  useEffect(() => {
    // Metrics observers are buffered, so loading after the first paint loses nothing.
    void afterInitialPaint().then(() => import("@/lib/performance"));
  }, []);
  return null;
}
