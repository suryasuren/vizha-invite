"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { VideoReview, type Category } from "./VideoReview";
import { VideoClip } from "./VideoClip";
import { AdminIcon } from "./AdminIcon";
import { ConfirmDialog } from "./ConfirmDialog";
import { adminAPI, errorMessage } from "./api";
import type { AdminAccess } from "./access";
import type { VideoDraft, VideoField, VideoMeta } from "./video-contracts";
import { changeVideo, uploadVideo } from "./video-upload";
import { PreviewPlayer } from "../video/PreviewPlayer";
import { useVideoPreview } from "../video/useVideoPreview";
import { wording } from "../video/video-words";
import styles from "./VideoTemplates.module.css";

const path = "/api/admin/videos/";
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
const status: Record<string, string> = {
  ready: "Private draft",
  working: "Preparing preview",
  queued: "Queued",
  failed: "Needs attention",
  uploading: "Incomplete upload",
  deleting: "Discarding",
};
type Dialog = {
  action:
    "add" | "resume" | "preview" | "discard" | "review" | "unpublish" | "clip";
  draft?: VideoDraft;
};

function Modal({
  title,
  help,
  close,
  children,
  wide = false,
}: {
  title: string;
  help: ReactNode;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    el.showModal();
    return () => {
      el.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      className={"admin-dialog " + (wide ? styles.wide : "")}
      ref={ref}
      aria-labelledby="video-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <div>
          <h2 id="video-title">{title}</h2>
          <p>{help}</p>
        </div>
        <button
          className="admin-icon-button"
          aria-label="Close"
          onClick={close}
        >
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}

function Upload({ draft, close }: { draft?: VideoDraft; close: () => void }) {
  const [file, setFile] = useState<File>(),
    [error, setError] = useState(""),
    [progress, setProgress] = useState<number | null>(null);
  const running = useRef<AbortController | null>(null);
  const busy = progress !== null;
  useEffect(() => () => running.current?.abort(), []);
  return (
    <Modal
      title={draft ? "Resume upload" : "Add video template"}
      help={
        draft
          ? "Choose the same ZIP to continue where you left off."
          : "Save a private draft and check the personalised video."
      }
      close={close}
    >
      <form
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!file || busy) return;
          const data = new FormData(event.currentTarget),
            controller = new AbortController();
          running.current = controller;
          setProgress(0);
          setError("");
          try {
            await uploadVideo(
              file,
              String(data.get("title")).trim(),
              String(data.get("price")).trim(),
              controller.signal,
              setProgress,
            );
            close();
          } catch (e) {
            if (!controller.signal.aborted) {
              controller.abort();
              setError(errorMessage(e));
              setProgress(null);
            }
          }
        }}
      >
        <div className="admin-dialog-body">
          <label>
            Template title
            <input
              name="title"
              placeholder="Enter a title"
              required
              maxLength={120}
              defaultValue={draft?.title}
              readOnly={!!draft || busy}
            />
          </label>
          <label className={styles.price}>
            Price (₹)
            <input
              name="price"
              type="number"
              placeholder="0.00"
              inputMode="decimal"
              min="0.01"
              max="1000000"
              step="0.01"
              required
              defaultValue={draft ? (draft.price / 100).toFixed(2) : ""}
              readOnly={!!draft || busy}
            />
          </label>
          <label className="admin-file-label">
            Template ZIP
            <span
              className="admin-file-zone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy) setFile(e.dataTransfer.files[0]);
              }}
            >
              <AdminIcon name="video" />
              <strong>{file?.name || "Choose a ZIP or drop it here"}</strong>
              <span>
                {file
                  ? (file.size / 1024 / 1024).toFixed(1) + " MiB"
                  : "Vizha video package · Up to 2 GiB"}
              </span>
              <input
                aria-label="Template ZIP"
                type="file"
                accept=".zip,application/zip"
                disabled={busy}
                onChange={(e) => setFile(e.target.files?.[0])}
              />
            </span>
          </label>
          <p className="admin-field-help">
            Include the clean film, watermarked preview, cover, fonts and
            editable field definitions. Upload only media you have permission to
            use.
          </p>
          {busy && (
            <div className="admin-upload-progress">
              <progress
                value={progress}
                max={100}
                aria-label="Upload progress"
              />
              <span role="status">
                {progress < 10 ? "Checking" : "Uploading"} · {progress}%
              </span>
            </div>
          )}
          {error && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
        </div>
        <footer>
          <button type="button" className="admin-secondary" onClick={close}>
            {busy ? "Pause upload" : "Cancel"}
          </button>
          <button className="admin-primary" disabled={busy || !file}>
            {busy ? "Saving…" : draft ? "Resume upload" : "Save draft"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

function Preview({
  draft,
  close,
  review,
}: {
  draft: VideoDraft;
  close: () => void;
  review: boolean;
}) {
  const [meta, setMeta] = useState<VideoMeta>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const groups = useMemo(() => {
    const sections = new Map<string, VideoField[]>();
    for (const field of meta?.fields ?? []) {
      const section = sections.get(field.group);
      if (section) section.push(field);
      else sections.set(field.group, [field]);
    }
    return Array.from(sections);
  }, [meta]);
  const proof =
    "/admin/video-templates/" + draft.id + "/proof/?v=" + draft.proof;
  const fieldsFailed = !meta && !!error;
  const { video, canvas, ...player } = useVideoPreview(
    { layout: proof + "&asset=layout", film: proof + "&asset=live", proof },
    meta,
    edited,
    overrides,
  );
  function retryPreview() {
    if (!meta) setError("");
    player.retry();
  }
  useEffect(() => {
    // Reload missing fields only. Retrying a stream must keep local edits
    // and independent placement overrides intact.
    if (meta) return;
    const controller = new AbortController();
    adminAPI<VideoMeta>(
      path + draft.id + "/",
      "GET",
      undefined,
      controller.signal,
    )
      .then((meta) => {
        if (controller.signal.aborted) return;
        setMeta(meta);
        setOverrides(
          Object.fromEntries(
            meta.layers
              .filter((l) => l.replacement !== null)
              .map((l) => [l.id, l.replacement!]),
          ),
        );
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(errorMessage(e));
      });
    return () => controller.abort();
  }, [draft.id, meta, player.attempt]);
  function previewStatus() {
    if (player.failed) return "Unable to load the saved proof.";
    if (player.layout === null)
      return "Live preview unavailable. Showing the saved proof.";
    if (player.saved) return "Showing the last rendered proof.";
    if (fieldsFailed) return "Unable to load the invitation fields.";
    if (!meta || !player.layout) return "Loading live preview…";
    if (player.overflow)
      return "This line may not fit. Shorten it before rendering.";
    return review
      ? "Live edits · Choose Render preview to save."
      : "Watermarked live preview";
  }
  return (
    <Modal
      wide
      title={draft.title}
      help={
        <span role="status">
          {previewStatus()}
          {player.layout === null && !player.failed && (
            <button
              type="button"
              className={styles.switchProof}
              onClick={retryPreview}
            >
              Retry live preview
            </button>
          )}
          {player.layout && (
            <button
              type="button"
              className={styles.switchProof}
              onClick={() => player.setSaved(!player.saved)}
            >
              {player.saved ? "Back to live preview" : "View saved proof"}
            </button>
          )}
        </span>
      }
      close={close}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!meta || busy) return;
          setBusy(true);
          try {
            await changeVideo({
              action: "proof",
              id: draft.id,
              values: meta.fields.map((field) => ({
                id: field.id,
                value: edited[field.id] ?? field.value,
              })),
              overrides: Object.entries(overrides).map(([id, value]) => ({
                id,
                value,
              })),
            });
            close();
          } catch (e) {
            setError(errorMessage(e));
            setBusy(false);
          }
        }}
      >
        <div className={"admin-dialog-body " + styles.preview}>
          <PreviewPlayer
            styles={styles}
            key={player.attempt + player.src}
            video={video}
            canvas={canvas}
            src={player.src}
            live={!!player.live}
            seconds={meta && meta.frames / meta.fps}
            loading={{
              ready: player.proof || (!!meta && !!player.live),
              layoutRead: player.layoutRead,
              proof: player.proof,
              failed: player.failed || (fieldsFailed && !player.proof),
              retry: retryPreview,
            }}
            onError={player.onError}
          />
          <div className={styles.fields}>
            {!meta &&
              (error ? (
                <button
                  type="button"
                  className="admin-secondary"
                  onClick={retryPreview}
                >
                  Retry loading fields
                </button>
              ) : (
                <span role="status">Loading invitation fields…</span>
              ))}
            {meta && (
              <>
                <strong>
                  {meta.fields.length} fields · {meta.layers.length} placements
                </strong>
                <div className={styles.groups}>
                  {groups.map(([group, fields]) => (
                    <section key={group} className={styles.group}>
                      <h3>{group}</h3>
                      {fields.map((f) => (
                        <label key={f.id}>
                          {f.label}
                          <input
                            disabled={!review || busy}
                            type={
                              ["date", "time"].includes(f.type)
                                ? f.type
                                : "text"
                            }
                            value={edited[f.id] ?? f.value}
                            required={f.required}
                            maxLength={400}
                            onFocus={() => player.jump({ field: f.id })}
                            onChange={(e) => {
                              player.jump({ field: f.id });
                              setEdited({ ...edited, [f.id]: e.target.value });
                            }}
                          />
                        </label>
                      ))}
                    </section>
                  ))}
                </div>
                {review && (
                  <button
                    type="button"
                    className="admin-secondary"
                    onClick={() => {
                      player.setSaved(false);
                      setEdited(
                        Object.fromEntries(
                          meta.fields.map((f) => [f.id, f.sample]),
                        ),
                      );
                      setOverrides({});
                    }}
                  >
                    Use original samples
                  </button>
                )}
                {Object.keys(overrides).length > 0 && (
                  <p role="status">
                    Independent lines keep their own text. Review them before
                    rendering.
                  </p>
                )}
                <details>
                  <summary>
                    Individual text placements ({Object.keys(overrides).length}{" "}
                    changed)
                  </summary>
                  <p className="admin-field-help">
                    Select a line to edit it separately. Clear the text to hide
                    it. Deselect to link it again.
                  </p>
                  {meta.layers
                    .filter((l) => l.override)
                    .map((l) => (
                      <div key={l.id}>
                        <button
                          type="button"
                          className={styles.seek}
                          onClick={() => player.jump({ layer: l.id })}
                        >
                          {(l.start / meta.fps).toFixed(1)}s · Jump to scene
                        </button>
                        <label className={styles.override}>
                          <input
                            type="checkbox"
                            disabled={
                              busy || !review || player.layout === undefined
                            }
                            checked={Object.hasOwn(overrides, l.id)}
                            onChange={(e) => {
                              const next = { ...overrides };
                              const placement = player.layout?.layers.find(
                                (row) => row.id === l.id,
                              );
                              if (e.target.checked)
                                next[l.id] = placement
                                  ? wording(placement, player.fields, overrides)
                                  : l.resolved;
                              else delete next[l.id];
                              player.jump({ layer: l.id });
                              setOverrides(next);
                            }}
                          />
                          {l.id}
                        </label>
                        {Object.hasOwn(overrides, l.id) && (
                          <input
                            aria-label={l.id}
                            value={overrides[l.id]}
                            maxLength={400}
                            disabled={busy || !review}
                            placeholder="Hidden"
                            onFocus={() => player.jump({ layer: l.id })}
                            onChange={(e) => {
                              player.jump({ layer: l.id });
                              setOverrides({
                                ...overrides,
                                [l.id]: e.target.value,
                              });
                            }}
                          />
                        )}
                      </div>
                    ))}
                </details>
              </>
            )}
          </div>
        </div>
        {error && (
          <p className="admin-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button className="admin-secondary" type="button" onClick={close}>
            Close
          </button>
          {review && (
            <button className="admin-primary" disabled={!meta || busy}>
              {busy ? "Queueing…" : "Render preview"}
            </button>
          )}
        </footer>
      </form>
    </Modal>
  );
}

export function VideoTemplates({ access }: { access: AdminAccess }) {
  const [drafts, setDrafts] = useState<VideoDraft[]>(),
    [page, setPage] = useState(1),
    [hasMore, setHasMore] = useState(false),
    [categories, setCategories] = useState<Category[]>([]),
    [modal, setModal] = useState<Dialog>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [version, reload] = useState(0);
  function close() {
    setModal(undefined);
    reload((v) => v + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const data = await adminAPI<{
          drafts: VideoDraft[];
          categories: Category[];
          hasMore: boolean;
        }>(path + "?page=" + page, "GET", undefined, controller.signal);
        if (controller.signal.aborted) return;
        if (!data.drafts.length && page > 1) {
          setPage(page - 1);
          return;
        }
        setHasMore(data.hasMore);
        setDrafts(data.drafts);
        setCategories(data.categories);
        setError("");
        if (
          data.drafts.some(
            (d) =>
              d.clipPending ||
              ["queued", "working", "deleting"].includes(d.state),
          )
        )
          timer = setTimeout(load, 6000);
      } catch (e) {
        if (!controller.signal.aborted) setError(errorMessage(e));
      }
    }
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [version, page]);
  async function action(
    draft: VideoDraft,
    action: "discard" | "retry" | "unpublish",
  ) {
    setBusy(true);
    setError("");
    try {
      await changeVideo(
        action === "unpublish"
          ? { action, id: draft.id, publication: draft.publication }
          : { action, id: draft.id },
      );
      close();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="admin-canvas admin-roles">
      <header className="admin-page-header">
        <div>
          <h1>Video Template</h1>
          <p>
            Upload a film, review the saved preview and publish it to the
            catalogue.
          </p>
        </div>
        {access.upload && (
          <button
            className="admin-primary"
            onClick={() => setModal({ action: "add" })}
          >
            <AdminIcon name="plus" />
            Add template
          </button>
        )}
      </header>
      {error && !modal && (
        <p role="alert" className="admin-error">
          {error}{" "}
          <button
            className="admin-secondary"
            onClick={() => reload((v) => v + 1)}
          >
            Refresh
          </button>
        </p>
      )}
      {!drafts && !error && (
        <div
          className={"admin-skeleton " + styles.skeleton}
          aria-label="Loading video templates"
        />
      )}
      {drafts?.length === 0 && (
        <div className="admin-empty admin-upcoming">
          <img src="/login/reel.webp" width={240} height={160} alt="" />
          <h2>No video templates yet</h2>
          <p>
            {access.upload
              ? "Add your first ZIP to generate a private preview."
              : "Uploaded videos will appear here."}
          </p>
        </div>
      )}
      {!!drafts?.length && (
        <section className="admin-team" aria-label="Video templates">
          {drafts.map((d) => (
            <article key={d.id} className={"admin-team-row " + styles.row}>
              <div className="admin-team-name">
                <span className="admin-avatar">
                  <AdminIcon name="video" />
                </span>
                <div>
                  <strong>{d.title}</strong>
                  <small>
                    {d.code && d.code + " · "}
                    {money.format(d.price / 100)}
                    {d.count > 0 &&
                      " · " + d.count + " fields · v" + d.revision}
                    {d.clipDuration && " · " + d.clipDuration + "s clip"}
                  </small>
                </div>
              </div>
              <div>
                <div className="admin-rights" role="status">
                  <span>
                    {d.clipPending
                      ? "Preparing clip"
                      : d.published
                        ? "Published"
                        : d.publication
                          ? "Ready to publish"
                          : status[d.state]}
                  </span>
                </div>
                {d.error && <small className="admin-error">{d.error}</small>}
              </div>
              <div className={"admin-team-actions " + styles.actions}>
                {d.proof && (
                  <button
                    className="admin-secondary"
                    onClick={() => setModal({ action: "preview", draft: d })}
                  >
                    Preview
                  </button>
                )}
                {d.state === "ready" &&
                  d.proof &&
                  (d.published
                    ? access.publish
                    : !d.publication && access.review) && (
                    <button
                      className="admin-secondary"
                      disabled={d.clipPending}
                      onClick={() => setModal({ action: "clip", draft: d })}
                    >
                      Card clip
                    </button>
                  )}
                {d.published && (
                  <Link
                    className="admin-secondary"
                    href="/video-invitations/"
                    prefetch={false}
                  >
                    View catalogue
                  </Link>
                )}
                {d.published && access.owner && (
                  <button
                    className="admin-secondary"
                    onClick={() => setModal({ action: "unpublish", draft: d })}
                  >
                    Unpublish
                  </button>
                )}
                {d.state === "ready" &&
                  d.proof &&
                  !d.published &&
                  !d.clipPending &&
                  !!d.clipDuration &&
                  (d.publication ? access.publish : access.review) && (
                    <button
                      className="admin-primary"
                      onClick={() => setModal({ action: "review", draft: d })}
                    >
                      {d.publication
                        ? "Publish"
                        : access.publish
                          ? "Review & publish"
                          : "Review"}
                    </button>
                  )}
                {access.upload &&
                  (access.owner || d.own) &&
                  !d.proof &&
                  ["failed", "uploading"].includes(d.state) && (
                    <>
                      {d.state === "failed" ? (
                        <button
                          className="admin-secondary"
                          disabled={busy}
                          onClick={() => action(d, "retry")}
                        >
                          Retry
                        </button>
                      ) : (
                        d.own && (
                          <button
                            className="admin-secondary"
                            onClick={() =>
                              setModal({ action: "resume", draft: d })
                            }
                          >
                            Resume
                          </button>
                        )
                      )}
                      <button
                        className="admin-secondary"
                        onClick={() =>
                          setModal({ action: "discard", draft: d })
                        }
                      >
                        Discard
                      </button>
                    </>
                  )}
              </div>
            </article>
          ))}
        </section>
      )}
      {(page > 1 || hasMore) && (
        <nav className="admin-pagination" aria-label="Video template pages">
          <button
            className="admin-secondary"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span>Page {page}</span>
          <button
            className="admin-secondary"
            disabled={!hasMore}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
      {modal && (modal.action === "add" || modal.action === "resume") && (
        <Upload
          draft={modal.draft}
          close={() => {
            if (modal.action === "add") setPage(1);
            close();
          }}
        />
      )}
      {modal?.action === "preview" && modal.draft && (
        <Preview
          draft={modal.draft}
          close={close}
          review={
            access.review &&
            modal.draft.state === "ready" &&
            !modal.draft.published
          }
        />
      )}
      {modal?.action === "clip" && modal.draft && (
        <Modal
          wide
          title="Card clip"
          help="Choose 5 to 10 seconds for the public preview."
          close={close}
        >
          <VideoClip draft={modal.draft} close={close} />
        </Modal>
      )}
      {modal?.action === "review" && modal.draft && (
        <Modal
          wide
          title={modal.draft.publication ? "Publish video" : "Review video"}
          help={
            "Only the selected clip (" +
            modal.draft.clipStart +
            "s–" +
            ((modal.draft.clipStart ?? 0) + (modal.draft.clipDuration ?? 0)) +
            "s) and cover will be public."
          }
          close={close}
        >
          <VideoReview
            draft={modal.draft}
            categories={categories}
            publish={access.publish}
            close={close}
          />
        </Modal>
      )}
      {modal?.action === "unpublish" && modal.draft && (
        <ConfirmDialog
          title="Unpublish this video?"
          message={
            modal.draft.title +
            " will leave the public catalogue. The draft and saved preview will remain available here."
          }
          confirmLabel="Unpublish"
          busyLabel="Unpublishing…"
          busy={busy}
          error={error}
          onClose={close}
          onConfirm={() => action(modal.draft!, "unpublish")}
        />
      )}
      {modal?.action === "discard" && modal.draft && (
        <ConfirmDialog
          title="Discard this upload?"
          message={
            modal.draft.title + " and its uploaded files will be removed."
          }
          confirmLabel="Discard"
          busyLabel="Discarding…"
          busy={busy}
          error={error}
          onClose={close}
          onConfirm={() => action(modal.draft!, "discard")}
        />
      )}
    </main>
  );
}
