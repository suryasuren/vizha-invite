"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

export function AdminRoot({ children }: { children: ReactNode }) {
  const segment = useSelectedLayoutSegment();
  if (segment === "login") return children;
  return <div className="admin-root">{children}</div>;
}
