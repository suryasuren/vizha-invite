"use client";
import { useEffect } from "react";
import { afterInitialPaint } from "@/lib/after-initial-paint";

export function PerformanceMonitor() {
  useEffect(() => {
    void afterInitialPaint().then(() => import("@/lib/performance"));
  }, []);
  return null;
}
