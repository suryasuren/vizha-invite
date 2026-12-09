"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ReviewTemplateDialog } from "./ReviewTemplateDialog";
import { AdminBrand } from "./AdminBrand";
import { AddTemplateDialog } from "./AddTemplateDialog";
import { adminAPI, errorMessage } from "./api";
import {
  TEMPLATE_CHUNK_BYTES,
  type TemplateList,
  type TemplateRow,
} from "./contracts";

function AdminIcon({
  name,
}: {
  name: "arrow" | "download" | "refresh" | "check" | "file" | "lock" | "close";
}) {
  const paths = {
    arrow: "M5 10h10m-4-4 4 4-4 4",
    download: "M10 3v9m-4-4 4 4 4-4M4 13v4h12v-4",
    refresh: "M16 8a6 6 0 1 0 0 5M16 3v5h-5",
    check: "m4 10 4 4 8-8",
    file: "M11 2H4v16h12V7l-5-5Zm0 0v5h5M7 11h6M7 14h4",
    lock: "M6 9V6a4 4 0 0 1 8 0v3M4 9h12v9H4zM10 12v3",
    close: "m5 5 10 10M15 5 5 15",
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
const formatPrice = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(paise / 100);
export function AdminTemplates({ email }: { email: string }) {
  const router = useRouter();
  const [data, setData] = useState<TemplateList | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState(""),
    [page, setPage] = useState(1);
  const [modal, setModal] = useState(false),
    [notice, setNotice] = useState(""),
    [downloading, setDownloading] = useState("");
  const [preparing, setPreparing] = useState("");
  const [review, setReview] = useState<TemplateRow | null>(null);
  const [discarding, setDiscarding] = useState("");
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
    [page, search, category],
  );
  useEffect(() => {
    const controller = new AbortController();
    // Fetch state belongs to this abortable request, including filter changes.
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
            <p className="admin-breadcrumb">
              Workspace <span aria-hidden="true">/</span> Templates
            </p>
            <h1>E Invite Templates</h1>
            <p>Manage the designs your customers make their own.</p>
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
        <section
          className="admin-library-panel"
          aria-labelledby="library-heading"
        >
          <div className="admin-library-heading">
            <h2 id="library-heading">Template library</h2>
            <span className="admin-list-count">
              {loading
                ? "Loading templates…"
                : `${data?.templates.length || 0} ${data?.hasMore || page > 1 ? "on this page" : data?.templates.length === 1 ? "template" : "templates"}`}
            </span>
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
              onClick={() => setRefresh((n) => n + 1)}
              disabled={loading}
            >
              <AdminIcon name="refresh" /> Refresh
            </button>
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
                <strong>{p.name}</strong> · Unfinished upload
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
          <div className="admin-table-wrap" aria-busy={loading}>
            <table className="admin-table">
              <caption className="admin-sr-only">
                E invitation PSD templates
              </caption>
              <thead>
                <tr>
                  <th scope="col">Template</th>
                  <th scope="col">Category</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="admin-amount">
                    Price
                  </th>
                  <th scope="col">Added</th>
                  <th scope="col">
                    <span className="admin-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading
                  ? Array.from({ length: 5 }, (_, i) => (
                      <tr
                        key={i}
                        className="admin-skeleton-row"
                        aria-hidden="true"
                      >
                        <td className="admin-template-name">
                          <div className="admin-template-identity">
                            <div className="admin-template-cover">
                              <span
                                className="admin-skeleton vz-skeleton-block"
                                style={{ width: "100%", height: "100%" }}
                              />
                            </div>
                            <div
                              className="admin-template-details"
                              style={{ flex: 1 }}
                            >
                              <strong>
                                <span className="vz-skeleton-block">
                                  &nbsp;
                                </span>
                              </strong>
                              <span className="admin-template-code">
                                <span
                                  className="vz-skeleton-block"
                                  style={{ width: "65%" }}
                                >
                                  &nbsp;
                                </span>
                              </span>
                              <span className="admin-template-file">
                                <span
                                  className="vz-skeleton-block"
                                  style={{ width: "85%" }}
                                >
                                  &nbsp;
                                </span>
                              </span>
                            </div>
                          </div>
                        </td>
                        <td data-label="Category">
                          <span className="admin-skeleton vz-skeleton-block" />
                        </td>
                        <td data-label="Status">
                          <span className="admin-skeleton vz-skeleton-block" />
                        </td>
                        <td className="admin-amount" data-label="Price">
                          <span className="admin-skeleton vz-skeleton-block" />
                        </td>
                        <td data-label="Added">
                          <span className="admin-skeleton vz-skeleton-block" />
                        </td>
                        <td className="admin-row-action">
                          <span
                            className="admin-skeleton vz-skeleton-block"
                            style={{ width: "110px", height: "44px" }}
                          />
                        </td>
                      </tr>
                    ))
                  : data?.templates.map((t) => (
                      <tr key={t.id}>
                        <td className="admin-template-name">
                          <div className="admin-template-identity">
                            <div className="admin-template-cover">
                              <AdminIcon name="file" />
                              {t.previewImage && (
                                <img
                                  src={t.previewImage}
                                  alt=""
                                  width={56}
                                  height={76}
                                  loading="lazy"
                                  onError={(event) => {
                                    event.currentTarget.style.display = "none";
                                  }}
                                />
                              )}
                            </div>
                            <div className="admin-template-details">
                              <strong>{t.name}</strong>
                              <span className="admin-template-code">
                                {t.code}
                              </span>
                              <span
                                className="admin-template-file"
                                title={t.filename}
                              >
                                {t.filename} ·{" "}
                                {(t.bytes / 1024 / 1024).toFixed(1)} MiB
                              </span>
                            </div>
                          </div>
                          {t.preparationError && (
                            <small className="admin-preparation-error">
                              {t.preparationError}
                            </small>
                          )}
                        </td>
                        <td data-label="Category">
                          <span className="admin-category-label">
                            {t.category}
                          </span>
                        </td>
                        <td data-label="Status">
                          <span
                            className={`admin-status admin-status-${preparing === t.id ? "preparing" : t.status}`}
                          >
                            <span aria-hidden="true" />
                            {preparing === t.id
                              ? "Preparing…"
                              : t.status === "published"
                                ? "Published"
                                : t.status === "ready"
                                  ? "Ready to publish"
                                  : "Draft"}
                          </span>
                        </td>
                        <td className="admin-amount" data-label="Price">
                          {formatPrice(t.unitAmount)}
                        </td>
                        <td data-label="Added">
                          {new Intl.DateTimeFormat("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            timeZone: "Asia/Kolkata",
                          }).format(new Date(t.createdAt))}
                        </td>
                        <td className="admin-row-action">
                          {t.status === "draft" && (
                            <button
                              className="admin-secondary"
                              disabled={!!preparing}
                              onClick={() => prepare(t)}
                            >
                              {preparing === t.id
                                ? "Preparing…"
                                : "Prepare template"}
                            </button>
                          )}
                          {t.status === "ready" && (
                            <button
                              className="admin-secondary"
                              onClick={() => setReview(t)}
                            >
                              Review &amp; publish
                            </button>
                          )}
                          {t.status === "published" && (
                            <Link
                              href={`/e-invitations/?occasion=${encodeURIComponent(t.categorySlug)}`}
                            >
                              View in catalogue <AdminIcon name="arrow" />
                            </Link>
                          )}

                          <button
                            className="admin-download-action"
                            title="Download original PSD"
                            disabled={Boolean(downloading)}
                            onClick={() => download(t)}
                            aria-label={`Download ${t.name} PSD`}
                          >
                            <AdminIcon name="download" />
                            {downloading === t.id ? "Downloading…" : "PSD"}
                          </button>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
            {loading && (
              <p role="status" className="admin-sr-only">
                Loading templates
              </p>
            )}
            {!loading && !error && data?.templates.length === 0 && (
              <div className="admin-empty">
                <h2>
                  {search || category
                    ? "No matching templates"
                    : "Your template library starts here"}
                </h2>
                <p>
                  {search || category
                    ? "Try another name or category to find your design."
                    : "Add your first PSD with a name, price, and category."}
                </p>
                {search || category ? (
                  <button
                    className="admin-secondary"
                    onClick={() => {
                      setQuery("");
                      setSearch("");
                      setCategory("");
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
          </div>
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
          <div className="admin-panel-footer">
            <span>
              <AdminIcon name="lock" />
              Original PSD files stay private.
            </span>
            <span>Prepare a draft, review it, then publish.</span>
          </div>
        </section>
      </main>
      {modal && (
        <AddTemplateDialog
          categories={data?.categories || []}
          onClose={closeModal}
          onSaved={() => {
            closeModal();
            setPage(1);
            setQuery("");
            setSearch("");
            setCategory("");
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
