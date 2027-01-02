"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { AdminBrand } from "./AdminBrand";
import { AdminIcon } from "./AdminIcon";
import { adminAPI, errorMessage } from "./api";
import { accessLabel, type AdminAccess } from "./access";

export function AdminSidebar({
  email,
  access,
}: {
  email: string;
  access: AdminAccess;
}) {
  const router = useRouter();
  const path = usePathname().replace(/\/$/, "");
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setSigningOut(true);
    setError("");
    try {
      await adminAPI("/api/auth/sign-out/", "POST", {});
      router.replace("/admin/login/");
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setSigningOut(false);
    }
  }
  return (
    <>
      <header className="admin-topbar">
        <AdminBrand />
        <Link
          href="/"
          className="admin-storefront-link"
          aria-label="View storefront"
          title="View storefront"
        >
          <AdminIcon name="store" />
          <span>View storefront</span>
          <AdminIcon name="external" />
        </Link>
        <div className="admin-account">
          <div className="admin-account-identity">
            <span className="admin-avatar" aria-hidden="true">
              {email.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <span className="admin-account-label">
                {access.owner ? "Administrator" : accessLabel(access)}
              </span>
              <span className="admin-account-email" title={email}>
                {email}
              </span>
            </div>
          </div>
          <button onClick={logout} disabled={signingOut}>
            <AdminIcon name="logout" />
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
          {error && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
        </div>
      </header>
      <aside className="admin-sidebar">
        <nav aria-label="Admin navigation">
          <p className="admin-nav-label">Workspace</p>
          <Link
            href="/admin/"
            aria-current={path === "/admin" ? "page" : undefined}
          >
            <AdminIcon name="grid" />E Invite Templates
          </Link>
          <Link
            href="/admin/video-templates/"
            prefetch={false}
            aria-current={
              path === "/admin/video-templates" ? "page" : undefined
            }
          >
            <AdminIcon name="video" />
            Video Template
          </Link>
          <Link
            href="/admin/web-invite-templates/"
            prefetch={false}
            aria-current={
              path === "/admin/web-invite-templates" ? "page" : undefined
            }
          >
            <AdminIcon name="globe" />
            Web Invite Template
          </Link>
          {access.owner && (
            <Link
              href="/admin/orders/"
              prefetch={false}
              aria-current={path === "/admin/orders" ? "page" : undefined}
            >
              <AdminIcon name="orders" />
              Orders
            </Link>
          )}
          {access.owner && (
            <Link
              href="/admin/roles/"
              prefetch={false}
              aria-current={path === "/admin/roles" ? "page" : undefined}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
              >
                <circle cx="7" cy="6" r="3" />
                <path d="M1.5 16v-1a5.5 4 0 0 1 11 0v1M13 3a3 3 0 0 1 0 6m1 2q4.5.5 4.5 5" />
              </svg>
              Role Management
            </Link>
          )}
        </nav>
      </aside>
    </>
  );
}
