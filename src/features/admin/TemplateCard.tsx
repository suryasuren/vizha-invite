"use client";
import Link from "next/link";
import { AdminIcon } from "./AdminIcon";
import { RowMenu, type RowMenuItem } from "./RowMenu";
import type { TemplateRow } from "./contracts";

const STATUS_LABELS: Record<TemplateRow["status"], string> = {
  draft: "Draft",
  ready: "Ready to publish",
  published: "Published",
  archived: "Archived",
};
const formatPrice = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(paise / 100);

/** One template in the library: artwork, status, details and its actions. */
export function TemplateCard({
  template: t,
  preparing,
  restoring,
  downloading,
  onPrepare,
  onReview,
  onRestore,
  onDownload,
  onArchive,
  onDelete,
}: {
  template: TemplateRow;
  /** Id of the template being prepared, restored or downloaded, if any. */
  preparing: string;
  restoring: string;
  downloading: string;
  onPrepare: () => void;
  onReview: () => void;
  onRestore: () => void;
  onDownload: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  const isPreparing = preparing === t.id;
  const menu: RowMenuItem[] = [
    {
      label: downloading === t.id ? "Downloading PSD…" : "Download PSD",
      disabled: Boolean(downloading),
      onSelect: onDownload,
    },
  ];
  if (t.status === "published")
    menu.push({ label: "Remove from catalogue", onSelect: onArchive });
  else if (t.status !== "archived")
    menu.push({
      label: "Delete template",
      danger: true,
      disabled: isPreparing,
      onSelect: onDelete,
    });
  return (
    <article className="admin-card">
      <div className="admin-card-art">
        <AdminIcon name="file" />
        {t.previewImage && (
          <img
            src={t.previewImage}
            alt=""
            width={300}
            height={400}
            loading="lazy"
            onError={(event) => {
              event.currentTarget.style.display = "none";
            }}
          />
        )}
      </div>
      <div className="admin-card-body">
        <span
          className={`admin-status admin-status-${isPreparing ? "preparing" : t.status}`}
        >
          <span aria-hidden="true" />
          {isPreparing ? "Preparing…" : STATUS_LABELS[t.status]}
        </span>
        <h2 className="admin-card-title" title={t.name}>
          {t.name}
        </h2>
        <p className="admin-card-meta">
          <span className="admin-template-code">{t.code}</span>
          <strong>{formatPrice(t.unitAmount)}</strong>
        </p>
        {t.preparationError && (
          <p className="admin-preparation-error">{t.preparationError}</p>
        )}
      </div>
      <div className="admin-card-actions">
        {t.status === "draft" && (
          <button
            className="admin-secondary"
            disabled={Boolean(preparing)}
            onClick={onPrepare}
          >
            {isPreparing ? "Preparing…" : "Prepare template"}
          </button>
        )}
        {t.status === "ready" && (
          <button className="admin-primary" onClick={onReview}>
            Review &amp; publish
          </button>
        )}
        {t.status === "published" && (
          <Link
            className="admin-secondary"
            href={`/e-invitations/?occasion=${encodeURIComponent(t.categorySlug)}`}
          >
            View in catalogue
          </Link>
        )}
        {t.status === "archived" && (
          <button
            className="admin-secondary"
            disabled={Boolean(restoring)}
            onClick={onRestore}
          >
            {restoring === t.id ? "Restoring…" : "Restore"}
          </button>
        )}
        <RowMenu label={`More actions for ${t.name}`} items={menu} />
      </div>
    </article>
  );
}
