"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { PreviewPlayer } from "../video/PreviewPlayer";
import { useVideoPreview } from "../video/useVideoPreview";
import { type EditorField, createFitCheck } from "../video/video-preview";
import styles from "./VideoEditor.module.css";

const noOverrides = {};
type Values = Record<string, string>;
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
});

const stepIcons = new Map([
  ["couple", "M12 21 3.6 12.7A5.6 5.6 0 0 1 12 5.3a5.6 5.6 0 0 1 8.4 7.4Z"],
  [
    "family",
    "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 4.3a4 4 0 0 1 0 7.4M18 14.3a5 5 0 0 1 4 4.9v.8",
  ],
  [
    "wedding",
    "M13 14a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0Zm9 0a5.5 5.5 0 1 1-11 0 5.5 5.5 0 1 1 11 0ZM12 2v3m-5-1 1.5 2m8.5-2-1.5 2",
  ],
  [
    "reception",
    "M10 4c1.1 6 2 7 8 8-6 1-7 2-8 8-1-6-2-7-8-8 6-1 7-2 8-8Zm9-2v6m-3-3h6m-3 12v4m-2-2h4",
  ],
  [
    "wording",
    "M3 21 7 17m0 0v-5l8.5-8.5a3.54 3.54 0 0 1 5 5L12 17H7Zm0 0 7-7m-2 7h9",
  ],
  [
    "review",
    "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  ],
]);

function display(field: EditorField, value: string) {
  if (!value) return "—";
  if (field.type === "date")
    return new Date(value + "T00:00:00Z").toLocaleDateString("en-GB", {
      dateStyle: "long",
      timeZone: "UTC",
    });
  if (field.type === "time")
    return new Date("2000-01-01T" + value + "Z").toLocaleTimeString("en-IN", {
      timeStyle: "short",
      timeZone: "UTC",
    });
  return value;
}

function PreviewLoading({
  video,
  progress,
  retry,
}: {
  video: RefObject<HTMLVideoElement | null>;
  progress: number | null;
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
    if (!buffering || !el) return;
    function measure() {
      if (!el?.duration) return;
      const ranges = el.buffered;
      let seconds = 0;
      for (let i = 0; i < ranges.length; i++)
        seconds += ranges.end(i) - ranges.start(i);
      setBuffered(Math.min(100, Math.floor((seconds / el.duration) * 100)));
    }
    measure();
    el.addEventListener("progress", measure);
    return () => el.removeEventListener("progress", measure);
  }, [buffering, video]);
  const label = buffering ? "Video buffered" : "Preparing preview";
  const percent = progress ?? buffered;
  return (
    <div className={styles.progress} data-buffering={buffering}>
      <div>
        <span>{label}</span>
        <strong>{percent}%</strong>
        <progress aria-label={label} max={100} value={percent} />
        {slow && (
          <button type="button" onClick={retry}>
            Retry loading
          </button>
        )}
      </div>
    </div>
  );
}

export default function VideoEditor({
  url,
  initial,
  remember,
  retry,
}: {
  url: string;
  initial?: Values;
  remember: (next: Values) => void;
  retry: () => void;
}) {
  const [edited, setEdited] = useState<Values>(initial ?? {});
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const {
    video,
    canvas,
    layout,
    layoutRead,
    fields,
    src,
    jump,
    restart,
    onError,
    failed,
  } = useVideoPreview(
    { layout: url + "?editor=layout", film: url + "?editor=film" },
    undefined,
    edited,
    noOverrides,
  );
  const form = layout?.form;
  // Start one range stream alongside the layout. Wait for the fonts before playing.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) el.src = url + "?editor=film";
    });
    return () => {
      cancelled = true;
      if (el.hasAttribute("src")) {
        el.removeAttribute("src");
        el.load();
      }
    };
  }, [url, video]);
  // The on-screen keyboard can cover a fixed dialog without resizing 100dvh.
  useEffect(() => {
    const viewport = window.visualViewport;
    const dialog = heading.current?.closest("dialog");
    if (!viewport || !dialog) return;
    let frame = 0;
    const reset = () => {
      cancelAnimationFrame(frame);
      dialog.removeAttribute("data-keyboard");
      dialog.style.removeProperty("--visible-height");
      dialog.style.removeProperty("--visible-top");
    };
    const resize = () => {
      const keyboard =
        viewport.scale === 1 && innerHeight - viewport.height > 120;
      if (keyboard) {
        dialog.setAttribute("data-keyboard", "");
        dialog.style.setProperty("--visible-height", viewport.height + "px");
        dialog.style.setProperty("--visible-top", viewport.offsetTop + "px");
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const area = scroll.current;
          const input = document.activeElement;
          if (
            !area ||
            !(input instanceof HTMLInputElement) ||
            !area.contains(input)
          )
            return;
          const field = input.getBoundingClientRect();
          const bounds = area.getBoundingClientRect();
          area.scrollTop +=
            field.top - bounds.top - (bounds.height - field.height) / 2;
        });
      } else reset();
    };
    viewport.addEventListener("resize", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      reset();
    };
  }, [form]);

  const groups = useMemo(() => {
    const map = new Map<string, EditorField[]>();
    for (const field of form?.fields ?? []) {
      const list = map.get(field.group) ?? [];
      list.push(field);
      map.set(field.group, list);
    }
    return Array.from(map);
  }, [form]);
  const checkFit = useMemo(() => layout && createFitCheck(layout), [layout]);
  const oversized = useMemo(() => checkFit?.(fields), [checkFit, fields]);
  const active = groups[step];
  const reviewing = !!form && !active;
  const steps = [...groups.map(([group]) => group), "Review"];
  const problem = (f: EditorField) =>
    f.required && !fields[f.id].trim()
      ? "This field is required."
      : oversized?.has(f.id)
        ? "Shorten this text to fit the scene."
        : "";
  const issue = groups.findIndex(([, list]) => list.some((f) => problem(f)));

  useEffect(() => {
    const el = video.current;
    if (!el || !src) return;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      void el.play().catch(() => {}); // Playback stays available through the controls.
    return () => {
      el.pause();
    };
  }, [src, video]);

  function update(next: Values) {
    setEdited(next);
    remember(next);
  }
  function move(index: number) {
    setStep(index);
    if (groups[index]) jump({ field: groups[index][1][0].id });
    else video.current?.pause();
    requestAnimationFrame(() => {
      if (!scroll.current?.contains(document.activeElement))
        heading.current?.focus({ preventScroll: true });
      nav.current
        ?.querySelector('[aria-current="step"]')
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
  if (failed || layout === null || (layout && !form))
    return (
      <div className={styles.body}>
        <div className={styles.media}>
          <video
            className={styles.player}
            playsInline
            controls
            poster={url + "?cover=1"}
            src={url}
          />
        </div>
        <div className={styles.error} role="alert">
          <h3>Live editing is unavailable</h3>
          <p>
            You can still watch the short preview. Try again to edit your
            invitation.
          </p>
          <button className={styles.primary} type="button" onClick={retry}>
            Try again
          </button>
        </div>
      </div>
    );
  return (
    <div className={styles.body}>
      <div className={styles.media}>
        <PreviewPlayer
          styles={styles}
          video={video}
          canvas={canvas}
          live={!!form}
          seconds={form && form.frames / form.fps}
          poster={url + "?cover=1"}
          loading={(metadata, playable, position) => (
            <PreviewLoading
              video={video}
              retry={retry}
              // Four independent readiness checks. The film can buffer while fonts load.
              progress={
                position > 0 && form
                  ? null
                  : [layoutRead, form, metadata, playable].filter(Boolean)
                      .length * 25
              }
            />
          )}
          onError={onError}
        />
      </div>
      {!form ? (
        <div className={styles.loading} role="status">
          Preparing live preview…
        </div>
      ) : (
        <form
          className={styles.editor}
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reviewing) move(step + 1);
            else if (issue >= 0) move(issue);
            else restart();
          }}
        >
          <nav
            className={styles.steps}
            aria-label="Personalisation steps"
            ref={nav}
          >
            {steps.map((label, i) => (
              <button
                key={i}
                type="button"
                aria-current={step === i ? "step" : undefined}
                aria-label={label}
                title={label}
                data-complete={
                  i < step && !groups[i][1].some((f) => problem(f))
                }
                onClick={() => move(i)}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="19"
                  height="19"
                  stroke="currentColor"
                  strokeWidth="1.65"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d={
                      stepIcons.get(label.toLowerCase()) ??
                      "M5 3h14v18H5ZM9 8h6m-6 4h6m-6 4h3"
                    }
                  />
                </svg>
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <div key={step} className={styles.scroll} ref={scroll}>
            <div className={styles.title}>
              <h3 tabIndex={-1} ref={heading}>
                {reviewing ? "Review your invitation" : active[0]}
              </h3>
              <span>
                Step {step + 1} of {steps.length}
              </span>
            </div>
            <p className={styles.hint}>
              {reviewing
                ? "Check each detail before playing your personalised preview."
                : "Select a field to see it in the video. Your edits appear live."}
            </p>
            {active ? (
              <div className={styles.fields}>
                {active[1].map((f) => {
                  const warning = problem(f);
                  return (
                    <label key={f.id}>
                      <span>
                        {f.label}
                        {!f.required && <small>Optional</small>}
                      </span>
                      <input
                        required={f.required}
                        type={
                          f.type === "date" || f.type === "time"
                            ? f.type
                            : "text"
                        }
                        maxLength={f.type === "character" ? 1 : 100}
                        value={fields[f.id]}
                        aria-invalid={!!warning}
                        aria-describedby={warning ? "error-" + f.id : undefined}
                        onFocus={(e) => {
                          jump({ field: f.id });
                          if (
                            e.target.type === "text" &&
                            !Object.hasOwn(edited, f.id)
                          )
                            e.target.select();
                        }}
                        onChange={(e) => {
                          jump({ field: f.id });
                          update({ ...edited, [f.id]: e.target.value });
                        }}
                      />
                      {warning && (
                        <small className={styles.warning} id={"error-" + f.id}>
                          {warning}
                        </small>
                      )}
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className={styles.summary}>
                {groups.map(([name, list], i) => (
                  <section key={name}>
                    <div>
                      <strong>{name}</strong>
                      <button
                        type="button"
                        onClick={() => move(i)}
                        aria-label={"Edit " + name}
                      >
                        Edit
                      </button>
                    </div>
                    <dl>
                      {list.map((f) => (
                        <div key={f.id}>
                          <dt>{f.label}</dt>
                          <dd
                            className={problem(f) ? styles.warning : undefined}
                          >
                            {problem(f) || display(f, fields[f.id])}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ))}
                <div>
                  <strong>Video invitation</strong>
                  <strong>{money.format(form.price / 100)}</strong>
                </div>
              </div>
            )}
          </div>
          <div className={styles.actions}>
            {step > 0 && (
              <button type="button" onClick={() => move(step - 1)}>
                Back
              </button>
            )}
            {active && (
              <button
                type="button"
                className={styles.reset}
                disabled={!active[1].some((f) => fields[f.id] !== f.value)}
                onClick={() => {
                  const next = { ...edited };
                  for (const f of active[1]) delete next[f.id];
                  update(next);
                  jump({ field: active[1][0].id });
                }}
              >
                Reset step
              </button>
            )}
            <button
              type="submit"
              className={styles.primary}
              disabled={!!active && active[1].some((f) => problem(f))}
            >
              {reviewing
                ? issue >= 0
                  ? "Check details"
                  : "Play from start"
                : step === groups.length - 1
                  ? "Review invitation"
                  : "Next"}
              {!reviewing && (
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 20 20"
                  aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3 10h14m-6-6 6 6-6 6" />
                </svg>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
