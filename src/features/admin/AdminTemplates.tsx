"use client";
import { accessLabel, type AdminAccess } from "./access";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { BrowserScope } from "@/lib/browser-scope";
import { initializeTabIndicator } from "@/lib/tab-indicator";
import { BackdropFilters } from "../storefront/BackdropFilters";
import { heroSourceSet } from "../storefront/hero-slides";
import { ReviewTemplateDialog } from "./ReviewTemplateDialog";
import { AdminSidebar } from "./AdminSidebar";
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

export function AdminTemplates({
  email,
  access,
}: {
  email: string;
  access: AdminAccess;
}) {
  const [data, setData] = useState<
      (TemplateList & { filter: StatusFilter }) | null
    >(null),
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
  const [refresh, setRefresh] = useState(0);
  const addButton = useRef<HTMLButtonElement>(null);
  const library = useRef<HTMLElement>(null);
  const moveIndicator = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const scope = new BrowserScope(library.current!, () => {});
    moveIndicator.current = initializeTabIndicator(scope, {
      container: ".admin-status-tabs",
      tab: "button",
      active: 'button[aria-pressed="true"]',
      className: "admin-status-indicator",
      group: "admin-status",
      timing: { duration: 260, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
    });
    return () => {
      moveIndicator.current = null;
      scope.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    moveIndicator.current?.();
  }, [status]);
  function selectStatus(value: StatusFilter) {
    if (value !== status) setLoading(true);
    setStatus(value);
    setPage(1);
  }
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
        if (!signal.aborted) setData({ ...result, filter: status });
      } catch (e) {
        if (!signal.aborted) {
          // A failed switch must not leave the previous tab's actions enabled.
          setData((current) => (current?.filter === status ? current : null));
          setError(errorMessage(e));
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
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
      setNotice(`${template.name} is ready for review.`);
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
  const hasFilters = Boolean(search || category || data?.filter);
  return (
    <div className="admin-workspace">
      <AdminSidebar email={email} access={access} />
      {review && (
        <ReviewTemplateDialog
          template={review}
          access={access}
          onClose={() => setReview(null)}
          onPublished={() => {
            setNotice(`${review.name} is published in ${review.category}.`);
            setReview(null);
            setRefresh((n) => n + 1);
          }}
        />
      )}
      <main className="admin-canvas">
        <header className="admin-page-header admin-library-header">
          <div>
            <h1>E Invite Templates</h1>
            <p>
              {access.owner
                ? "Upload, review and publish invitation designs."
                : "Your access · " + accessLabel(access)}
            </p>
          </div>
          {access.upload && (
            <button
              ref={addButton}
              className="admin-primary"
              onClick={() => setModal(true)}
              disabled={!data?.categories.length}
            >
              <AdminIcon name="plus" /> Add template
            </button>
          )}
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
        <section
          ref={library}
          className="admin-library"
          aria-label="Template library"
        >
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
                    onClick={() => selectStatus(value)}
                  >
                    {label}
                    <span className="admin-tab-count">{count ?? "–"}</span>
                  </button>
                );
              })}
            </div>
            <div className="admin-toolbar">
              <label className="admin-search">
                <span className="admin-sr-only">Search templates</span>
                <AdminIcon name="search" />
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
                <AdminIcon name="chevron" />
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
          {access.upload &&
            data?.pending.map((p) => (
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
              ? Array.from({ length: 5 }, (_, i) => (
                  <li key={i} aria-hidden="true">
                    <div className="admin-card admin-skeleton-card">
                      <div className="admin-card-heading">
                        <span className="admin-skeleton vz-skeleton-block" />
                      </div>
                      <span className="admin-card-art vz-skeleton-block" />
                      <div className="admin-card-body">
                        <span className="admin-skeleton vz-skeleton-block" />
                        <span className="admin-skeleton vz-skeleton-block" />
                      </div>
                      <div className="admin-card-actions">
                        <span className="admin-skeleton vz-skeleton-block" />
                      </div>
                    </div>
                  </li>
                ))
              : data?.templates.map((t) => (
                  <li key={t.id}>
                    <TemplateCard
                      template={t}
                      access={access}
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
              {hasFilters && (
                <>
                  <BackdropFilters />
                  <picture>
                    <source
                      type="image/avif"
                      sizes="240px"
                      srcSet={heroSourceSet("mandap")}
                    />
                    <img
                      className="admin-empty-invite"
                      src="/assets/hero-mandap.webp"
                      alt=""
                      width={240}
                      height={160}
                    />
                  </picture>
                </>
              )}
              <h2>
                {hasFilters
                  ? "No matching templates"
                  : "Your template library starts here"}
              </h2>
              <p>
                {hasFilters
                  ? "Try another name, category or status to find your design."
                  : !access.upload
                    ? "Templates will appear here when they are uploaded."
                    : "Add your first PSD with a name, price, and category."}
              </p>
              {hasFilters ? (
                <button
                  className="admin-secondary"
                  onClick={() => {
                    setQuery("");
                    setSearch("");
                    setCategory("");
                    selectStatus("");
                  }}
                >
                  Clear filters
                </button>
              ) : (
                access.upload && (
                  <button
                    className="admin-secondary"
                    onClick={() => setModal(true)}
                    disabled={!data?.categories.length}
                  >
                    Add your first template
                  </button>
                )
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
            Only owners can download original PSD files.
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
              "Template saved. Choose Prepare template to make it available for review.",
            );
          }}
        />
      )}
    </div>
  );
}
