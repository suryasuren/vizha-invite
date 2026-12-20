"use client";

import type { ReactNode } from "react";
import { PageSurface } from "@/components/PageSurface";
import { initialize } from "./initialize-preview";

const styles = [
  "/styles.css",
  "/assets/storefront.css",
  "/assets/studio.css",
  "/assets/studio-advanced.css",
  "/assets/studio-inspector.css",
  "/assets/studio-mobile.css",
];

export function StudioSurface({ children }: { children: ReactNode }) {
  return (
    <PageSurface feature="studio" styles={styles} initializer={initialize}>
      {children}
    </PageSurface>
  );
}
