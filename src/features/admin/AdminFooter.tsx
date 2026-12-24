import Link from "next/link";
import { AdminIcon } from "./AdminIcon";

export function AdminFooter({ owner = false }: { owner?: boolean }) {
  const staging = process.env.APP_ENV !== "production";
  const environment = staging ? "Staging" : "Production";

  return (
    <footer className="admin-footer">
      <div className="admin-footer-inner">
        <p className="admin-footer-brand">
          <svg
            aria-hidden="true"
            viewBox="0 0 32 20"
            fill="none"
            stroke="currentColor"
            strokeLinejoin="round"
          >
            <path d="M16 18C9 13 10 7 16 2c6 5 7 11 0 16ZM16 18C8 18 4 13 3 6c4 0 7 2 9 4m4 8c8 0 12-5 13-12-4 0-7 2-9 4" />
          </svg>
          © {new Date().getUTCFullYear()} <strong>Vizha Invites</strong>
        </p>
        <nav aria-label="Admin quick links">
          <Link href="/admin/" prefetch={false}>
            Templates
          </Link>
          {owner && (
            <Link href="/admin/roles/" prefetch={false}>
              Role Management
            </Link>
          )}
          {owner && staging && (
            <Link href="/admin/payments/" prefetch={false}>
              Payment Reviews
            </Link>
          )}
          <Link href="/e-invitations/" prefetch={false}>
            Catalogue <AdminIcon name="external" />
          </Link>
          <Link href="/" prefetch={false}>
            Storefront <AdminIcon name="external" />
          </Link>
        </nav>
        <p>
          <AdminIcon name="lock" />
          Admin workspace
          <span className="admin-environment" data-environment={environment}>
            {environment}
          </span>
        </p>
      </div>
    </footer>
  );
}
