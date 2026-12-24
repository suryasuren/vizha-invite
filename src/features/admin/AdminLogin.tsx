"use client";

import type { ReactNode } from "react";
import { PageSurface } from "@/components/PageSurface";
import type { BrowserScope } from "@/lib/browser-scope";
import { initialize } from "@/features/login/initialize";
import { adminAPI } from "./api";

function initializeAdmin(scope: BrowserScope) {
  initialize(scope, async () => {
    await adminAPI("/api/admin/session/", "GET", undefined, scope.signal);
    // Start the private workspace with a fresh server render and its own styles.
    if (!scope.disposed)
      window.location.replace(new URL("/admin/", window.location.origin).href);
  });
}

export function AdminLogin({ children }: { children: ReactNode }) {
  return (
    <PageSurface
      feature="login"
      styles={["/assets/storefront.css", "/login/login.css"]}
      initializer={initializeAdmin}
    >
      {children}
    </PageSurface>
  );
}
