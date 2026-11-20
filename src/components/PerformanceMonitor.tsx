"use client";
import { useEffect } from "react";

export function PerformanceMonitor() {
  useEffect(() => {
    void import("@/lib/performance");
  }, []);
  return null;
}
