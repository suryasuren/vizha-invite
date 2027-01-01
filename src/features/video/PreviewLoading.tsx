import { useEffect, useState, type RefObject } from "react";
import { bufferedPercent } from "./preview-progress";
import styles from "./PreviewLoading.module.css";

export function PreviewLoading({
  video,
  progress,
  failed,
  retry,
}: {
  video: RefObject<HTMLVideoElement | null>;
  progress: number | null;
  failed: boolean;
  retry: () => void;
}) {
  const [slow, setSlow] = useState(false);
  const [buffered, setBuffered] = useState(0);
  const buffering = progress === null;
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 12000);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const el = video.current;
    if (!buffering || !el || failed) return;
    function measure() {
      if (el) setBuffered(bufferedPercent(el.buffered, el.duration));
    }
    measure();
    el.addEventListener("progress", measure);
    el.addEventListener("loadedmetadata", measure);
    return () => {
      el.removeEventListener("progress", measure);
      el.removeEventListener("loadedmetadata", measure);
    };
  }, [buffering, video, failed]);
  const label = buffering ? "Video buffered" : "Preparing preview";
  const percent = progress ?? buffered;
  return (
    <div className={styles.progress} data-buffering={buffering}>
      <div>
        {failed ? (
          <span role="alert">Preview unavailable</span>
        ) : (
          <>
            <span>{label}</span>
            <strong>{percent}%</strong>
            <progress aria-label={label} max={100} value={percent} />
          </>
        )}
        {(failed || slow) && (
          <button type="button" onClick={retry}>
            Retry loading
          </button>
        )}
      </div>
    </div>
  );
}
