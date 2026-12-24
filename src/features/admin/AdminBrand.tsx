import Link from "next/link";
export function AdminBrand() {
  return (
    <Link
      className="admin-brand"
      href="/admin/"
      aria-label="Vizha Invites admin"
    >
      <img src="/login/vizha-emblem.webp" alt="" width={36} height={36} />
      <span>
        Vizha <span>Invites</span>
      </span>
      <small className="admin-brand-sub">Admin</small>
    </Link>
  );
}
