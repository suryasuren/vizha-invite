"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReviewTemplateDialog } from "./ReviewTemplateDialog";
import { AdminBrand } from "./AdminBrand";
import { AddTemplateDialog } from "./AddTemplateDialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { AdminIcon } from "./AdminIcon";
import { TemplateCard } from "./TemplateCard";
import { adminAPI, errorMessage } from "./api";
import {
  TEMPLATE_CHUNK_BYTES,
  type TemplateList,
  type TemplateRow,
} from "./contracts";

type StatusFilter = "" | TemplateRow["status"];
const STATUS_TABS: [StatusFilter, string][] = [
  ["", "All"],
  ["draft", "Drafts"],
  ["ready", "Ready to publish"],
  ["published", "Published"],
  ["archived", "Archived"],
];

export function AdminTemplates({ email }: { email: string }) {
  const router = useRouter();
  const [data, setData] = useState<TemplateList | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [status, setStatus] = useState<StatusFilter>(""),
    [page, setPage] = useState(1);
  const [modal, setModal] = useState(false),
    [notice, setNotice] = useState(""),
    [downloading, setDownloading] = useState("");
  const [preparing, setPreparing] = useState("");
  const [review, setReview] = useState<TemplateRow | null>(null);
  const [discarding, setDiscarding] = useState("");
  const [removal, setRemoval] = useState<{
      template: TemplateRow;
      kind: "delete" | "archive";
    } | null>(null),
    [removing, setRemoving] = useState(false),
    [removalError, setRemovalError] = useState(""),
    [restoring, setRestoring] = useState("");
  const [refresh, setRefresh] = useState(0),
    [signingOut, setSigningOut] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);
  const load = useCallback(
    async (signal: AbortSignal) => {
      setLoading(true);
      setError("");
      try {
        const params = new URLSearchParams({
          page: String(page),
          q: search,
          category,
          status,
        });
        const result = await adminAPI<TemplateList>(
          `/api/admin/templates/?${params}`,
          "GET",
          undefined,
          signal,
        );
        if (!signal.aborted) setData(result);
      } catch (e) {
        if (!signal.aborted) setError(errorMessage(e));
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [page, search, category, status],
  );
  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load, refresh]);
  async function prepare(template: TemplateRow) {
    setPreparing(template.id);
    setError("");
    setNotice(
      "Preparing the preview and editable invitation. Keep this page open.",
    );
    try {
      await adminAPI(`/api/admin/templates/${template.id}/prepare/`, "POST");
      setNotice(
        `${template.name} is ready. Review the preview, then publish it.`,
      );
    } catch (e) {
      setError(errorMessage(e));
      setNotice("");
    } finally {
      setPreparing("");
      setRefresh((n) => n + 1);
    }
  }
  async function remove() {
    if (!removal) return;
    const { template, kind } = removal;
    setRemoving(true);
    setRemovalError("");
    try {
      if (kind === "delete")
        await adminAPI(`/api/admin/templates/${template.id}/draft/`, "DELETE");
      else
        await adminAPI(`/api/admin/templates/${template.id}/listing/`, "POST", {
          listed: false,
        });
      setRemoval(null);
      setNotice(
        kind === "delete"
          ? `${template.name} was deleted.`
          : `${template.name} was removed from the catalogue. You can restore it at any time.`,
      );
      setRefresh((n) => n + 1);
      requestAnimationFrame(() => addButton.current?.focus());
    } catch (e) {
      setRemovalError(errorMessage(e));
    } finally {
      setRemoving(false);
    }
  }
  function ask(template: TemplateRow, kind: "delete" | "archive") {
    setRemovalError("");
    setRemoval({ template, kind });
  }
  async function restore(template: TemplateRow) {
    setRestoring(template.id);
    setError("");
    try {
      await adminAPI(`/api/admin/templates/${template.id}/listing/`, "POST", {
        listed: true,
      });
      setNotice(`${template.name} is back in the catalogue.`);
      setRefresh((n) => n + 1);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setRestoring("");
    }
  }
  async function discard(id: string) {
    setDiscarding(id);
    setError("");
    try {
      await adminAPI(`/api/admin/templates/${id}/`, "DELETE");
      setRefresh((n) => n + 1);
      setNotice("Unfinished upload discarded.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDiscarding("");
    }
  }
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
  async function download(template: TemplateRow) {
    if (downloading) return;
    setDownloading(template.id);
    setNotice("");
    setError("");
    try {
      const buffers: ArrayBuffer[] = [];
      for (
        let part = 0;
        part < Math.ceil(template.bytes / TEMPLATE_CHUNK_BYTES);
        part++
      ) {
        const result = await adminAPI<{ base64: string; sha256: string }>(
          `/api/admin/templates/${template.id}/chunks/${part}/`,
        );
        const bytes = Uint8Array.from(atob(result.base64), (c) =>
          c.charCodeAt(0),
        );
        const hash = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          (n) => n.toString(16).padStart(2, "0"),
        ).join("");
        if (hash !== result.sha256)
          throw Error(
            "The download failed its integrity check. Please try again.",
          );
        buffers.push(bytes.buffer);
      }
      const blob = new Blob(buffers, { type: "image/vnd.adobe.photoshop" });
      if (blob.size !== template.bytes)
        throw Error("The download was incomplete. Please retry.");
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = `${template.code}.psd`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setNotice(`${template.name} is ready to download.`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDownloading("");
    }
  }
  function closeModal() {
    setModal(false);
    requestAnimationFrame(() => addButton.current?.focus());
  }
  return (
    <div className="admin-workspace">
      <aside className="admin-sidebar">
        <AdminBrand />
        <nav aria-label="Admin navigation">
          <p className="admin-nav-label">Workspace</p>
          <Link href="/admin/" aria-current="page">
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
        </nav>
        <div className="admin-account">
          <div className="admin-account-identity">
            <span className="admin-avatar" aria-hidden="true">
              {email.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <span className="admin-account-label">Administrator</span>
              <span className="admin-account-email" title={email}>
                {email}
              </span>
            </div>
          </div>
          <button onClick={logout} disabled={signingOut}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
          <Link href="/" className="admin-storefront-link">
            View storefront <AdminIcon name="arrow" />
          </Link>
        </div>
      </aside>
      {review && (
        <ReviewTemplateDialog
          template={review}
          onClose={() => setReview(null)}
          onPublished={() => {
            setNotice(`${review.name} is published in ${review.category}.`);
            setReview(null);
            setRefresh((n) => n + 1);
          }}
        />
      )}
      <main className="admin-canvas">
        <header className="admin-page-header">
          <div>
            <h1>E Invite Templates</h1>
            <p>Upload PSD designs, review them and publish to the catalogue.</p>
          </div>
          <button
            ref={addButton}
            className="admin-primary"
            onClick={() => setModal(true)}
            disabled={!data?.categories.length}
          >
            <span aria-hidden="true">＋</span> Add template
          </button>
        </header>
        {notice && (
          <div className="admin-success admin-workspace-notice" role="status">
            <AdminIcon name="check" />
            <p>{notice}</p>
            <button
              aria-label="Dismiss notification"
              onClick={() => setNotice("")}
            >
              <AdminIcon name="close" />
            </button>
          </div>
        )}
        <section className="admin-library" aria-label="Template library">
          <div className="admin-library-bar">
            <div
              className="admin-status-tabs"
              role="group"
              aria-label="Filter by status"
            >
              {STATUS_TABS.map(([value, label]) => {
                const counts = data?.counts;
                const count = !counts
                  ? null
                  : value
                    ? counts[value]
                    : Object.values(counts).reduce((sum, n) => sum + n, 0);
                return (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={status === value}
                    onClick={() => {
                      setStatus(value);
                      setPage(1);
                    }}
                  >
                    {label}
                    {count !== null && (
                      <span className="admin-tab-count">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="admin-toolbar">
              <label className="admin-search">
                <span className="admin-sr-only">Search templates</span>
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
                  <circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" />
                  <path d="m13 13 4 4" stroke="currentColor" />
                </svg>
                <input
                  type="search"
                  placeholder="Search by name or code"
                  maxLength={100}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <label className="admin-filter">
                <span className="admin-sr-only">Filter by category</span>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All categories</option>
                  {data?.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="admin-refresh"
                aria-label="Refresh"
                title="Refresh"
                onClick={() => setRefresh((n) => n + 1)}
                disabled={loading}
              >
                <AdminIcon name="refresh" />
              </button>
            </div>
          </div>
          {error && (
            <div className="admin-error" role="alert">
              {error}{" "}
              <button onClick={() => setRefresh((n) => n + 1)}>
                Try again
              </button>
            </div>
          )}
          {data?.pending.map((p) => (
            <div className="admin-pending" key={p.id}>
              <span>
                <strong>{p.name}</strong> ·{" "}
                {p.sha256
                  ? "To resume, choose Add template and select the same PSD."
                  : "Unfinished upload"}
              </span>
              <button
                disabled={Boolean(discarding)}
                onClick={() => discard(p.id)}
              >
                {discarding === p.id ? "Discarding…" : "Discard upload"}
              </button>
            </div>
          ))}
          <span className="admin-sr-only" role="status">
            {loading ? "Loading templates…" : ""}
          </span>
          <ul
            className="admin-gallery"
            aria-label="Templates"
            aria-busy={loading}
          >
            {loading
              ? Array.from({ length: 8 }, (_, i) => (
                  <li
                    key={i}
                    className="admin-skeleton-card"
                    aria-hidden="true"
                  >
                    <span className="admin-card-art vz-skeleton-block" />
                    <span
                      className="admin-skeleton vz-skeleton-block"
                      style={{ width: "70%" }}
                    />
                    <span
                      className="admin-skeleton vz-skeleton-block"
                      style={{ width: "45%" }}
                    />
                  </li>
                ))
              : data?.templates.map((t) => (
                  <li key={t.id}>
                    <TemplateCard
                      template={t}
                      preparing={preparing}
                      restoring={restoring}
                      downloading={downloading}
                      onPrepare={() => prepare(t)}
                      onReview={() => setReview(t)}
                      onRestore={() => restore(t)}
                      onDownload={() => download(t)}
                      onArchive={() => ask(t, "archive")}
                      onDelete={() => ask(t, "delete")}
                    />
                  </li>
                ))}
          </ul>
          {!loading && !error && data?.templates.length === 0 && (
            <div className="admin-empty">
              <h2>
                {search || category || status
                  ? "No matching templates"
                  : "Your template library starts here"}
              </h2>
              <p>
                {search || category || status
                  ? "Try another name, category or status to find your design."
                  : "Add your first PSD with a name, price, and category."}
              </p>
              {search || category || status ? (
                <button
                  className="admin-secondary"
                  onClick={() => {
                    setQuery("");
                    setSearch("");
                    setCategory("");
                    setStatus("");
                    setPage(1);
                  }}
                >
                  Clear filters
                </button>
              ) : (
                <button
                  className="admin-secondary"
                  onClick={() => setModal(true)}
                  disabled={!data?.categories.length}
                >
                  Add your first template
                </button>
              )}
            </div>
          )}
          {data && (page > 1 || data.hasMore) && (
            <nav className="admin-pagination" aria-label="Template pages">
              <button
                className="admin-secondary"
                disabled={page === 1 || loading}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>Page {page}</span>
              <button
                className="admin-secondary"
                disabled={!data.hasMore || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </nav>
          )}
          <p className="admin-library-note">
            <AdminIcon name="lock" />
            Original PSD files stay private. Prepare → Review → Publish.
          </p>
        </section>
      </main>
      {removal && (
        <ConfirmDialog
          title={
            removal.kind === "delete"
              ? `Delete ${removal.template.name}?`
              : `Remove ${removal.template.name} from the catalogue?`
          }
          message={
            removal.kind === "delete"
              ? `This permanently deletes ${removal.template.code} with its PSD file, previews and translations. It can't be undone.`
              : "Customers will no longer see or buy it. Anyone who already bought it or saved an invitation from it keeps it. You can restore it at any time."
          }
          confirmLabel={
            removal.kind === "delete"
              ? "Delete template"
              : "Remove from catalogue"
          }
          busyLabel={removal.kind === "delete" ? "Deleting…" : "Removing…"}
          busy={removing}
          error={removalError}
          onConfirm={remove}
          onClose={() => setRemoval(null)}
        />
      )}
      {modal && (
        <AddTemplateDialog
          categories={data?.categories || []}
          pending={data?.pending || []}
          onClose={() => {
            closeModal();
            setRefresh((n) => n + 1);
          }}
          onSaved={() => {
            closeModal();
            setPage(1);
            setQuery("");
            setSearch("");
            setCategory("");
            setStatus("");
            setRefresh((n) => n + 1);
            setNotice(
              "Template saved. Choose Prepare template, then review and publish it to the catalogue.",
            );
          }}
        />
      )}
    </div>
  );
}
