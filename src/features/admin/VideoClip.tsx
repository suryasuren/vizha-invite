"use client";

import { useRef, useState } from "react";
import type { VideoDraft } from "./video-contracts";
import { changeVideo } from "./video-upload";
import { errorMessage } from "./api";
import styles from "./VideoTemplates.module.css";

const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

export function VideoClip({
  draft,
  close,
}: {
  draft: VideoDraft;
  close: () => void;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const [length, setLength] = useState(0);
  const [start, setStart] = useState(String(draft.clipStart ?? 0));
  const [duration, setDuration] = useState(draft.clipDuration ?? 8);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const from = Number(start);
  const end = from + duration;
  const valid =
    start !== "" && Number.isInteger(from) && from >= 0 && end <= length;
  const unchanged = from === draft.clipStart && duration === draft.clipDuration;
  function stop() {
    player.current?.pause();
    setPlaying(false);
  }
  function seek(value: string) {
    stop();
    setStart(value);
    const time = Number(value);
    if (player.current && time >= 0 && time < length)
      player.current.currentTime = time;
  }
  function preview() {
    const video = player.current;
    if (!video || !valid) return;
    if (playing) return stop();
    video.currentTime = from;
    setPlaying(true);
    void video.play().catch(() => setPlaying(false));
  }
  return (
    <form
      aria-busy={busy}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !valid || unchanged) return;
        stop();
        setBusy(true);
        setError("");
        try {
          await changeVideo({
            action: "clip",
            id: draft.id,
            proof: draft.proof,
            publication: draft.publication,
            start: from,
            duration,
          });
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
              preload="metadata"
              aria-label="Full invitation for clip selection"
              src={
                "/admin/video-templates/" +
                draft.id +
                "/proof/?v=" +
                draft.proof +
                "&asset=sample"
              }
              onLoadedMetadata={({ currentTarget: v }) => {
                const total = Math.floor(v.duration);
                setLength(total);
                if (total < 5)
                  setError("Choose a video at least five seconds long.");
                if (!draft.clipDuration) setDuration(Math.min(8, total));
                v.currentTime = draft.clipStart ?? 0;
              }}
              onTimeUpdate={({ currentTarget: v }) => {
                if (playing && v.currentTime >= end) stop();
              }}
              onPause={() => setPlaying(false)}
              onError={() => {
                setLength(0);
                setError(
                  "Could not load the full video. Reopen the clip editor to retry.",
                );
              }}
            />
          </div>
        </div>
        <div className={styles.review}>
          <div>
            <h3>{draft.title}</h3>
            <p>
              {draft.published
                ? "The current clip stays public until your replacement is ready."
                : "This clip will appear on the homepage and in the catalogue after publication."}
            </p>
          </div>
          <div className={styles.clipFields}>
            <label>
              Start (seconds)
              <input
                type="number"
                required
                min={0}
                max={Math.max(0, length - duration)}
                step={1}
                value={start}
                disabled={busy || !length}
                onChange={(e) => seek(e.target.value)}
              />
            </label>
            <label>
              Duration
              <select
                value={duration}
                disabled={busy || !length}
                onChange={(e) => {
                  stop();
                  setDuration(Number(e.target.value));
                }}
              >
                {[5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n} disabled={n > length}>
                    {n} seconds
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <strong aria-live="polite">
              {!length
                ? "Loading video…"
                : valid
                  ? clock(from) + " – " + clock(end) + " of " + clock(length)
                  : "Choose a start between 0 and " +
                    Math.max(0, length - duration) +
                    " seconds."}
            </strong>
            <input
              className={styles.clipRange}
              aria-label="Clip start"
              type="range"
              min={0}
              max={Math.max(0, length - duration)}
              disabled={busy || !length}
              value={from}
              onChange={(e) => seek(e.target.value)}
            />
          </div>
          <div className={styles.clipButtons}>
            <button
              type="button"
              className="admin-secondary"
              disabled={!length || busy}
              onClick={() =>
                seek(String(Math.floor(player.current!.currentTime)))
              }
            >
              Use current time
            </button>
            <button
              type="button"
              className="admin-secondary"
              disabled={!valid || busy}
              onClick={preview}
            >
              {playing ? "Pause clip" : "Play clip"}
            </button>
          </div>
          {error && (
            <p role="alert" className="admin-error">
              {error}
            </p>
          )}
        </div>
      </div>
      <footer>
        <button className="admin-secondary" type="button" onClick={close}>
          Cancel
        </button>
        <button
          className="admin-primary"
          disabled={!valid || busy || unchanged}
        >
          {busy ? "Saving…" : "Save clip"}
        </button>
      </footer>
    </form>
  );
}
