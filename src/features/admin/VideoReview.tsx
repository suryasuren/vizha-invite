"use client";
import { useRef, useState } from "react";
import type { VideoDraft } from "./video-contracts";
import { changeVideo } from "./video-upload";
import { errorMessage } from "./api";
import styles from "./VideoTemplates.module.css";

export type Category = { id: string; name: string };
export function VideoReview({
  draft,
  categories,
  publish,
  close,
}: {
  draft: VideoDraft;
  categories: Category[];
  publish: boolean;
  close: () => void;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const [frame, setFrame] = useState("");
  const [ready, setReady] = useState(false);
  const [category, setCategory] = useState(draft.category || "");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saved = !!draft.publication;
  const sample =
    "/admin/video-templates/" + draft.id + "/proof/?v=" + draft.proof;
  const cover = saved
    ? sample + "&asset=cover&review=" + draft.publication
    : frame;
  const [coverReady, setCoverReady] = useState(false);
  function capture() {
    const video = player.current;
    if (!video || video.readyState < 2 || video.seeking) return;
    video.pause();
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 640;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, 360, 640);
    const next = canvas.toDataURL("image/jpeg", 0.88);
    if (next !== frame) {
      setConfirmed(false);
      setCoverReady(false);
      setFrame(next);
    }
  }
  const enabled = ready && coverReady && !!category && confirmed && !busy;
  return (
    <form
      aria-busy={busy}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!enabled) return;
        setBusy(true);
        setError("");
        try {
          await changeVideo(
            saved
              ? {
                  action: "publish",
                  id: draft.id,
                  publication: draft.publication,
                }
              : {
                  action: "review",
                  id: draft.id,
                  proof: draft.proof,
                  category,
                  cover: frame.split(",")[1],
                  rights: confirmed,
                  publish,
                },
          );
          close();
        } catch (e) {
          setError(errorMessage(e));
          setBusy(false);
        }
      }}
    >
      <div className={"admin-dialog-body " + styles.preview}>
        <div className={styles.stage}>
          <div className={styles.player}>
            <video
              ref={player}
              controls
              playsInline
              preload="auto"
              src={sample + "&asset=sample"}
              aria-label="Catalogue video sample"
              onLoadedData={() => {
                setReady(true);
                if (!saved) capture();
              }}
              onError={() => {
                setReady(false);
                setError(
                  "Could not open this saved preview. Close and try again.",
                );
              }}
            />
          </div>
        </div>
        <div className={styles.review}>
          <div>
            <h3>{draft.title}</h3>
            <p>
              {new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: "INR",
              }).format(draft.price / 100)}{" "}
              · English · v{draft.revision}
            </p>
            <p>
              {draft.count} editable fields · {draft.placements} placements
            </p>
          </div>
          <label>
            Category
            <select
              required
              disabled={saved || busy}
              value={category}
              onChange={(e) => {
                setConfirmed(false);
                setCategory(e.target.value);
              }}
            >
              <option value="">Select a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.cover}>
            <div>
              {cover && (
                <img
                  src={cover}
                  alt="Catalogue cover"
                  width="72"
                  height="128"
                  onLoad={() => setCoverReady(true)}
                  onError={() => {
                    setCoverReady(false);
                    setError("Cover unavailable. Reopen the review.");
                  }}
                />
              )}
            </div>
            <div>
              <strong>Catalogue cover</strong>
              {!saved && (
                <>
                  <p>Pause on a frame you like.</p>
                  <button
                    type="button"
                    className="admin-secondary"
                    disabled={!ready || busy}
                    onClick={capture}
                  >
                    Use current frame
                  </button>
                </>
              )}
            </div>
          </div>
          <label className={styles.consent}>
            <input
              required
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {saved
              ? "I’ve checked the approved sample and cover and am ready to publish."
              : "I’ve checked the sample text and confirm we have permission to display the footage, music, fonts and sample details publicly."}
          </label>
          {error && (
            <p className="admin-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      <footer>
        <button
          type="button"
          className="admin-secondary"
          disabled={busy}
          onClick={close}
        >
          Cancel
        </button>
        <button className="admin-primary" disabled={!enabled}>
          {busy
            ? "Saving…"
            : publish
              ? "Publish video"
              : "Approve for publishing"}
        </button>
      </footer>
    </form>
  );
}
