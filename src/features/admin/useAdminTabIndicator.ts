import { useLayoutEffect, useRef } from "react";
import { BrowserScope } from "@/lib/browser-scope";
import { initializeTabIndicator } from "@/lib/tab-indicator";

export function useAdminTabIndicator(selection: string) {
  const bar = useRef<HTMLDivElement>(null);
  const moveIndicator = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const scope = new BrowserScope(bar.current!, () => {});
    moveIndicator.current = initializeTabIndicator(scope, {
      container: ".admin-status-tabs",
      tab: "button",
      active: 'button[aria-pressed="true"]',
      className: "admin-status-indicator",
      group: "admin-status",
      timing: { duration: 260, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
    });
    return () => {
      moveIndicator.current = null;
      scope.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    moveIndicator.current?.();
  }, [selection]);
  return bar;
}
