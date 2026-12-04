import Link from "next/link";
export function AdminBrand() {
  return (
    <Link
      className="admin-brand"
      href="/admin/"
      aria-label="Vizha Invites admin"
    >
      <svg aria-hidden="true" viewBox="0 0 32 36" fill="none">
        <path
          d="M4 7 16 31 28 7M10 7l6 12 6-12M16 3v4"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path d="m5 8 11-5 11 5" stroke="currentColor" strokeWidth="1.2" />
      </svg>
      <span>
        vizha<span className="admin-brand-sub">Invites · Admin</span>
      </span>
    </Link>
  );
}
