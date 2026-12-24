"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminBrand } from "./AdminBrand";
import { AdminIcon } from "./AdminIcon";
import { adminAPI, errorMessage } from "./api";
import { accessLabel, type AdminAccess } from "./access";

export function AdminSidebar({
  email,
  access,
  roles = false,
}: {
  email: string;
  access: AdminAccess;
  roles?: boolean;
}) {
  const router = useRouter();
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
    <aside className="admin-sidebar">
      <AdminBrand />
      <nav aria-label="Admin navigation">
        <p className="admin-nav-label">Workspace</p>
        <Link href="/admin/" aria-current={roles ? undefined : "page"}>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
            <rect
              x="3"
              y="2"
              width="14"
              height="16"
              rx="1"
              stroke="currentColor"
            />
            <path d="M6 7h8M6 10h8M6 13h5" stroke="currentColor" />
          </svg>
          E Invite Templates
        </Link>
        {access.owner && (
          <Link
            href="/admin/roles/"
            prefetch={false}
            aria-current={roles ? "page" : undefined}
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
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
        {error && (
          <p role="alert" className="admin-error">
            {error}
          </p>
        )}
        <Link href="/" className="admin-storefront-link">
          View storefront <AdminIcon name="arrow" />
        </Link>
      </div>
    </aside>
  );
}
