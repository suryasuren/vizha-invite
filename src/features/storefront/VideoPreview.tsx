"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import type { VideoListing } from "@/server/commerce/video-catalogue";
import styles from "./VideoCatalogue.module.css";
import editor from "./VideoEditor.module.css";
import { readVideoDraft, writeVideoDraft } from "./video-drafts.js";
import { requestJSON } from "@/lib/browser/http.js";

const VideoEditor = dynamic(() => import("./VideoEditor"), {
  loading: () => (
    <div className={editor.loading} role="status">
      Opening editor…
    </div>
  ),
});
type Sample = Pick<VideoListing, "id" | "title" | "seconds" | "cartDesign">;
type VideoValues = Record<string, string>;
type CartEdit = {
  fields: VideoValues;
  language?: "en" | "ta" | "hi" | "te" | "kn" | "ml";
  fontStyle?: string;
};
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
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<(Sample & { initial?: CartEdit })>();
  const [drafts] = useState(() => new Map<string, Record<string, string>>());
  const [attempt, setAttempt] = useState(0);
  const play = useCallback((item: Sample, initial?: CartEdit) => {
    setSelected({ ...item, initial });
  }, []);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!selected || !dialog) return;
    if (!dialog.open) dialog.showModal();
  }, [selected?.id]);
  const viewer =
    selected &&
    createPortal(
      <dialog
        ref={dialogRef}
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
            initial={
              selected.initial?.fields ??
              drafts.get(selected.id) ??
              readVideoDraft(localStorage, selected.id)
            }
            initialLanguage={selected.initial?.language ?? "en"}
            initialFontStyle={selected.initial?.fontStyle ?? "template"}
            remember={(values) => {
              const next = writeVideoDraft(localStorage, selected.id, values);
              drafts.set(selected.id, next ?? values);
            }}
            retry={() => setAttempt((n) => n + 1)}
            addToCart={async (values, language, fontStyle) => {
              if (language !== "en" || fontStyle !== "template")
                throw new Error(
                  "Final video delivery currently supports English with the template lettering. Please choose those options before adding this video to your cart.",
                );
              const id = crypto.randomUUID();
              const item = {
                version: 1,
                id,
                design: selected.cartDesign,
                language: (
                  {
                    en: "en",
                    ta: "ta",
                    hi: "hi",
                    te: "te",
                    kn: "kn",
                    ml: "ml",
                  } as const
                )[language],
                origin: "video" as const,
                videoId: selected.id,
                fields: values,
                fontStyle,
                updatedAt: 0,
              };
              await requestJSON(
                { disposed: false, fetch: window.fetch.bind(window) },
                `/api/cart/items/${encodeURIComponent(id)}/`,
                {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ item, expectedUpdatedAt: null }),
                },
                {
                  timeoutMs: 20000,
                  retries: 0,
                  message: "Sign in to add this video invitation to your cart.",
                },
              );
              window.dispatchEvent(
                new CustomEvent("vizha:cart-change", {
                  detail: {
                    committed: true,
                    message: "Video invitation added to your cart.",
                  },
                }),
              );
              router.push("/cart/");
            }}
          />
        </div>
      </dialog>,
      document.body,
    );
  return { play, viewer };
}
