import { useState, type RefObject, type ReactNode } from "react";

function timestamp(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}

export function PreviewPlayer({
  styles,
  poster,
  seconds,
  video,
  canvas,
  src,
  live,
  loading,
  onError,
}: {
  styles: Record<string, string>;
  poster?: string;
  seconds?: number;
  video: RefObject<HTMLVideoElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  src?: string;
  live: boolean;
  loading?: (
    metadataReady: boolean,
    playable: boolean,
    position: number,
  ) => ReactNode;
  onError: () => void;
}) {
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const preparing = !!loading && !live;
  function toggle() {
    const el = video.current;
    if (!el || preparing) return;
    if (el.paused)
      void el.play().catch((error) => {
        if (error.name !== "AbortError") onError();
      });
    else el.pause();
  }
  return (
    <div className={styles.stage}>
      <div className={styles.player} aria-busy={waiting || preparing}>
        <video
          ref={video}
          poster={poster}
          src={src}
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-label={
            live || poster ? "Live video preview" : "Private video proof"
          }
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
          onCanPlay={() => setWaiting(false)}
          onPlaying={() => setWaiting(false)}
          onWaiting={() => setWaiting(true)}
          onSeeking={() => setWaiting(true)}
          onSeeked={(e) => setWaiting(e.currentTarget.readyState < 2)}
          onClick={toggle}
          onError={onError}
          muted={muted}
        />
        {live && (
          <canvas width={540} height={960} ref={canvas} aria-hidden="true" />
        )}
        {(waiting || preparing) && loading?.(duration > 0, !waiting, time)}
      </div>
      <div className={styles.controls}>
        <button
          type="button"
          aria-label={paused ? "Play preview" : "Pause preview"}
          disabled={!duration || preparing}
          onClick={toggle}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
            <path
              d={paused ? "M5 3 17 10 5 17Z" : "M5 3h4v14H5zM12 3h4v14h-4z"}
            />
          </svg>
        </button>
        <span>
          {timestamp(time)} / {timestamp(duration || seconds || 0)}
        </span>
        <input
          type="range"
          aria-label="Seek preview"
          min="0"
          max={duration}
          step="0.01"
          value={time}
          disabled={!duration || preparing}
          onChange={(e) => {
            const t = e.target.valueAsNumber;
            setTime(t);
            if (video.current) video.current.currentTime = t;
          }}
        />
        <button
          type="button"
          aria-label={muted ? "Unmute preview" : "Mute preview"}
          onClick={() => setMuted(!muted)}
        >
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d="M2 7h3l5-4v14l-5-4H2z" />
            <path
              d={muted ? "m13 8 5 5m0-5-5 5" : "M13 7q2.5 3 0 6m2-9q5 6 0 12"}
            />
          </svg>
        </button>
        {document.fullscreenEnabled && (
          <button
            type="button"
            aria-label="Toggle fullscreen"
            onClick={(e) => {
              const container = e.currentTarget.parentElement!.parentElement!;
              void (
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : container.requestFullscreen()
              ).catch(() => {});
            }}
          >
            <svg
              viewBox="0 0 20 20"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <path d="M3 7V3h4m6 0h4v4m0 6v4h-4m-6 0H3v-4" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
