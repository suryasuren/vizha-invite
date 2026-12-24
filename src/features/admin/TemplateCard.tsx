"use client";
import Link from "next/link";
import { AdminIcon } from "./AdminIcon";
import { RowMenu, type RowMenuItem } from "./RowMenu";
import type { AdminAccess } from "./access";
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
  access,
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
  access: AdminAccess;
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
  const menu: RowMenuItem[] = [];
  if (access.owner) {
    menu.push({
      label: downloading === t.id ? "Downloading PSD…" : "Download PSD",
      disabled: Boolean(downloading),
      onSelect: onDownload,
    });
    if (t.status === "published")
      menu.push({ label: "Remove from catalogue", onSelect: onArchive });
    else if (t.status !== "archived")
      menu.push({
        label: "Delete template",
        danger: true,
        disabled: isPreparing,
        onSelect: onDelete,
      });
  }
  return (
    <article className="admin-card">
      <div className="admin-card-heading">
        <span
          className={`admin-status admin-status-${isPreparing ? "preparing" : t.status}`}
        >
          <span aria-hidden="true" />
          {isPreparing ? "Preparing…" : STATUS_LABELS[t.status]}
        </span>
        {menu.length > 0 && (
          <RowMenu label={`More actions for ${t.name}`} items={menu} />
        )}
      </div>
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
        <h2 className="admin-card-title" title={t.name}>
          {t.name}
        </h2>
        <strong className="admin-card-price">
          {formatPrice(t.unitAmount)}
        </strong>
        <p className="admin-card-meta">
          <span className="admin-template-code">{t.code}</span>
          <span className="admin-card-category" title={t.category}>
            {t.category}
          </span>
        </p>
        {t.preparationError && (
          <p className="admin-preparation-error">{t.preparationError}</p>
        )}
      </div>
      <div className="admin-card-actions">
        {access.upload && t.status === "draft" && (
          <button
            className="admin-secondary"
            disabled={Boolean(preparing)}
            onClick={onPrepare}
          >
            {isPreparing ? "Preparing…" : "Prepare template"}
          </button>
        )}
        {(access.review || access.publish) && t.status === "ready" && (
          <button className="admin-primary" onClick={onReview}>
            {access.publish
              ? access.review
                ? "Review & publish"
                : "Preview & publish"
              : "Review template"}{" "}
            <AdminIcon name="arrow" />
          </button>
        )}
        {t.status === "published" && (
          <Link
            className="admin-secondary"
            href={`/e-invitations/?occasion=${encodeURIComponent(t.categorySlug)}`}
          >
            View in catalogue <AdminIcon name="external" />
          </Link>
        )}
        {access.owner && t.status === "archived" && (
          <button
            className="admin-secondary"
            disabled={Boolean(restoring)}
            onClick={onRestore}
          >
            {restoring === t.id ? "Restoring…" : "Restore"}
          </button>
        )}
      </div>
    </article>
  );
}
