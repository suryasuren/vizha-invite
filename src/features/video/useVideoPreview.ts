import { useEffect, useMemo, useRef, useState } from "react";
import type { VideoMeta } from "../admin/video-contracts";
import {
  compositor,
  loadLayout,
  selectedScriptFontStyle,
  videoLanguageFont,
  type LiveLayout,
  type VideoFontStyle,
} from "./video-preview";
import { editFrame, type Target } from "./video-words";
import type { VideoLanguage } from "./video-words";

export function useVideoPreview(
  urls: { layout: string; film: string; proof?: string },
  admin: VideoMeta | undefined,
  edited: Record<string, string>,
  overrides: Record<string, string>,
  style: VideoFontStyle = "template",
  language: VideoLanguage = "en",
) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [loadedLayout, setLayout] = useState<LiveLayout | null>();
  const [attempt, setAttempt] = useState(0);
  // A rejected stream may finish before the layout request. A late layout
  // response must never switch playback back to that broken stream.
  const [filmFailed, setFilmFailed] = useState(false);
  const layout = filmFailed ? null : loadedLayout;
  const [layoutRead, setLayoutRead] = useState(false);
  const [target, setTarget] = useState<Target>();
  const [overflow, setOverflow] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, showSaved] = useState(false);
  const meta = admin ?? layout?.form;
  const fields = useMemo(
    () =>
      Object.fromEntries(
        (meta?.fields ?? []).map((f) => [f.id, edited[f.id] ?? f.value]),
      ),
    [meta, edited],
  );
  const live = layout && !saved;
  const src = (saved || layout === null) && urls.proof ? urls.proof : urls.film;
  const proof = src === urls.proof;

  useEffect(() => {
    if (filmFailed) return;
    const controller = new AbortController();
    let current: LiveLayout | undefined;
    // Skip a mount that has already been discarded before starting either transfer.
    queueMicrotask(async () => {
      if (controller.signal.aborted) return;
      try {
        const result = await loadLayout(
          urls.layout,
          // Keep the editor from sitting on its loading state for half a minute
          // when a saved preview asset is slow or the connection stalls.
          AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
          () => {
            if (!controller.signal.aborted) setLayoutRead(true);
          },
        );
        if (controller.signal.aborted) return result.dispose();
        current = result;
        setLayout(result);
      } catch {
        if (!controller.signal.aborted) setLayout(null);
      }
    });
    return () => {
      controller.abort();
      current?.dispose();
    };
  }, [urls.layout, attempt, filmFailed]);

  useEffect(() => {
    const el = video.current;
    if (!meta || !el || !live || !layout) return;
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const draw = compositor(ctx, layout, fields, overrides, style, language);
    const scriptFont = videoLanguageFont[language];
    const selectedScriptStyle = selectedScriptFontStyle(language, style);
    const fontsToLoad = [
      scriptFont && `600 16px "${scriptFont}"`,
      selectedScriptStyle &&
        `${selectedScriptStyle.weight} 16px "${selectedScriptStyle.family}"`,
    ].filter((font): font is string => !!font);
    let languageFontsReady = fontsToLoad.length === 0;
    let last = -1;
    let handle = 0;
    const supportsVideoFrames =
      typeof el.requestVideoFrameCallback === "function";
    function paint(time: number) {
      if (!languageFontsReady) return;
      const frame = Math.min(
        meta!.frames - 1,
        Math.floor(time * meta!.fps + 0.0001),
      );
      if (frame === last) return;
      last = frame;
      setOverflow(draw(frame));
    }
    function sync() {
      if (!el!.seeking) paint(el!.currentTime);
    }
    function stop() {
      if (supportsVideoFrames) el!.cancelVideoFrameCallback(handle);
      else cancelAnimationFrame(handle);
      handle = 0;
    }
    function play() {
      if (handle || el!.paused) return;
      handle = supportsVideoFrames
        ? el!.requestVideoFrameCallback((_, data) => {
            handle = 0;
            if (!el!.seeking) paint(data.mediaTime);
            play();
          })
        : requestAnimationFrame(() => {
            handle = 0;
            sync();
            play();
          });
    }
    function show() {
      if (!el!.readyState) return;
      if (target) {
        const frame = editFrame(
          layout!.layers,
          target,
          overrides,
          Math.floor(el!.currentTime * meta!.fps),
        );
        if (frame !== undefined) {
          el!.pause();
          if (Math.floor(el!.currentTime * meta!.fps) !== frame)
            el!.currentTime = (frame + 0.1) / meta!.fps;
        }
      }
      sync();
      play();
    }
    el.addEventListener("loadedmetadata", show);
    el.addEventListener("seeked", sync);
    el.addEventListener("play", play);
    el.addEventListener("pause", stop);
    el.addEventListener("ended", sync);
    if (fontsToLoad.length) {
      void Promise.all(
        fontsToLoad.map((font) => document.fonts.load(font)),
      ).then(
        () => {
          languageFontsReady = true;
          show();
        },
        () => {
          languageFontsReady = true;
          show();
        },
      );
    } else show();
    return () => {
      stop();
      el.removeEventListener("loadedmetadata", show);
      el.removeEventListener("seeked", sync);
      el.removeEventListener("play", play);
      el.removeEventListener("pause", stop);
      el.removeEventListener("ended", sync);
    };
  }, [meta, layout, live, target, fields, overrides, style, language]);

  function setSaved(value: boolean) {
    if (saved !== value) setFailed(false);
    showSaved(value);
  }
  function retry() {
    setFailed(false);
    setFilmFailed(false);
    setLayoutRead(false);
    setLayout(undefined);
    setOverflow(false);
    if (layout === null) showSaved(false);
    setAttempt((n) => n + 1);
  }
  function jump(next: Target) {
    setSaved(false);
    setTarget(next);
    if (layout === null && "layer" in next && video.current && admin) {
      const layer = admin.layers.find((l) => l.id === next.layer);
      if (layer) video.current.currentTime = layer.start / admin.fps;
    }
  }
  function restart() {
    const el = video.current;
    if (!el) return;
    el.currentTime = 0;
    void el.play().catch(() => {});
  }
  function onError() {
    if (proof) setFailed(true);
    else setFilmFailed(true);
  }
  return {
    video,
    canvas,
    fields,
    layout,
    layoutRead,
    src,
    proof,
    retry,
    attempt,
    live,
    jump,
    restart,
    onError,
    failed,
    overflow,
    saved,
    setSaved,
  };
}
