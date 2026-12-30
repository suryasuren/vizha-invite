"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import type { VideoListing } from "@/server/commerce/video-catalogue";
import styles from "./VideoCatalogue.module.css";
import editor from "./VideoEditor.module.css";
import { readVideoDraft, writeVideoDraft } from "./video-drafts.js";

const VideoEditor = dynamic(() => import("./VideoEditor"), {
  loading: () => (
    <div className={editor.loading} role="status">
      Opening editor…
    </div>
  ),
});
type Sample = Pick<VideoListing, "id" | "title" | "seconds">;
const sample = (id: string) => "/video-invitations/" + id + "/preview/";
export function VideoCover({
  item,
  hovered = false,
}: {
  item: Sample;
  hovered?: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = player.current;
    if (!hovered || !video) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches || document.hidden) return;
    // Avoid loading a film when the pointer is just crossing the row.
    const timer = window.setTimeout(() => {
      video.muted = true;
      video.src = sample(item.id);
      void video.play().catch(() => {
        // Autoplay may be disabled. The cover remains clickable.
      });
    }, 180);
    const stop = () => {
      window.clearTimeout(timer);
      setPlaying(false);
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
    document.addEventListener("visibilitychange", stop);
    motion.addEventListener("change", stop);
    return () => {
      document.removeEventListener("visibilitychange", stop);
      motion.removeEventListener("change", stop);
      stop();
    };
  }, [hovered, item.id]);
  return (
    <>
      <img
        width="360"
        height="640"
        alt=""
        loading="lazy"
        src={sample(item.id) + "?cover=1"}
        onError={(e) => {
          e.currentTarget.hidden = true;
        }}
      />
      <span className={styles.play} aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M6 4a1 1 0 0 1 1.5-.9l14 8a1 1 0 0 1 0 1.8l-14 8A1 1 0 0 1 6 20z" />
        </svg>
      </span>
      {hovered && (
        <video
          ref={player}
          muted
          playsInline
          loop
          aria-hidden="true"
          data-playing={playing || undefined}
          onPlaying={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setPlaying(false)}
        />
      )}
      <span className={styles.duration}>
        {hovered && playing
          ? "Preview"
          : `${Math.floor(item.seconds / 60)}:${String(item.seconds % 60).padStart(2, "0")}`}
      </span>
    </>
  );
}
export function useVideoPreview() {
  const [selected, setSelected] = useState<Sample>();
  const [drafts] = useState(() => new Map<string, Record<string, string>>());
  const [attempt, setAttempt] = useState(0);
  const viewer =
    selected &&
    createPortal(
      <dialog
        ref={(dialog) => {
          if (dialog && !dialog.open) dialog.showModal();
        }}
        className={editor.dialog}
        aria-labelledby="sample-name"
        onClose={() => setSelected(undefined)}
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.close();
        }}
      >
        <div className={editor.shell}>
          <header className={editor.header}>
            <div>
              <img
                src="/login/vizha-emblem.webp"
                width="34"
                height="40"
                alt=""
              />
              <h2 id="sample-name" title={selected.title}>
                {selected.title}
              </h2>
              <p>
                <span>Live preview</span>
                {Math.floor(selected.seconds / 60)}:
                {String(selected.seconds % 60).padStart(2, "0")}
                <span>Full HD final video</span>
              </p>
            </div>
            <button
              type="button"
              aria-label="Close preview"
              onClick={(e) => e.currentTarget.closest("dialog")?.close()}
            >
              <svg
                width="19"
                height="19"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M5 5l10 10M15 5 5 15" />
              </svg>
            </button>
          </header>
          <VideoEditor
            key={attempt}
            url={sample(selected.id)}
            initial={drafts.get(selected.id) ?? readVideoDraft(localStorage, selected.id)}
            remember={(values) => {
              const next = writeVideoDraft(localStorage, selected.id, values);
              drafts.set(selected.id, next ?? values);
            }}
            retry={() => setAttempt((n) => n + 1)}
          />
        </div>
      </dialog>,
      document.body,
    );
  return { play: setSelected, viewer };
}
