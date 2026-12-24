import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminRoot } from "@/features/admin/AdminRoot";
import "@/features/admin/admin.css";
export const metadata: Metadata = {
  title: "Admin — Vizha Invites",
  robots: { index: false, follow: false },
};
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminRoot>{children}</AdminRoot>;
}
