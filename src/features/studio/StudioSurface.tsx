"use client";

import type { ReactNode } from "react";
import { PageSurface } from "@/components/PageSurface";
import { initialize } from "./initialize";

const styles = [
  "/assets/fonts.css",
  "/styles.css",
  "/assets/storefront.css",
  "/assets/studio.css",
  "/assets/studio-advanced.css",
  "/assets/studio-inspector.css",
];

// Fetch the editor controller with its route instead of after hydration.
export function StudioSurface({ children }: { children: ReactNode }) {
  return (
    <PageSurface feature="studio" styles={styles} initializer={initialize}>
      {children}
    </PageSurface>
  );
}
