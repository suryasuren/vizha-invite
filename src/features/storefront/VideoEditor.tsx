"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { PreviewPlayer } from "../video/PreviewPlayer";
import { useVideoPreview } from "../video/useVideoPreview";
import {
  type EditorField,
  type VideoFontStyle,
  createFitCheck,
  scriptFontStyles,
  videoLanguageFont,
} from "../video/video-preview";
import type { VideoLanguage } from "../video/video-words";
import styles from "./VideoEditor.module.css";

const noOverrides = {};
const videoLanguages: { id: VideoLanguage; label: string; name: string }[] = [
  { id: "en", label: "English", name: "English" },
  { id: "ta", label: "தமிழ்", name: "Tamil" },
  { id: "hi", label: "हिन्दी", name: "Hindi" },
  { id: "te", label: "తెలుగు", name: "Telugu" },
  { id: "kn", label: "ಕನ್ನಡ", name: "Kannada" },
  { id: "ml", label: "മലയാളം", name: "Malayalam" },
];
type Values = Record<string, string>;
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
});

function display(
  field: EditorField,
  value: string,
  language: VideoLanguage = "en",
) {
  if (!value) return "—";
  const locale = {
    en: "en-GB",
    ta: "ta-IN",
    hi: "hi-IN",
    te: "te-IN",
    kn: "kn-IN",
    ml: "ml-IN",
  }[language];
  if (field.type === "date")
    return new Date(value + "T00:00:00Z").toLocaleDateString(locale, {
      dateStyle: "long",
      timeZone: "UTC",
    });
  if (field.type === "time")
    return new Date("2000-01-01T" + value + "Z").toLocaleTimeString(locale, {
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

function TransliterationSuggestions({
  value,
  language,
  onSelect,
}: {
  value: string;
  language: VideoLanguage;
  onSelect: (word: string, replacement: string) => void;
}) {
  const [suggestionState, setSuggestionState] = useState<{
    key: string;
    items: string[];
  }>({ key: "", items: [] });
  const match = value.match(/([a-z]+(?:['-][a-z]+)*)$/i);
  const word = match?.[1] ?? "";
  const key = language + ":" + word.toLowerCase();
  const suggestions = suggestionState.key === key ? suggestionState.items : [];

  useEffect(() => {
    if (language === "en" || !word) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetch("/api/transliterate/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word, language }),
        signal: controller.signal,
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: { suggestions?: unknown } | null) => {
          if (!Array.isArray(data?.suggestions)) return;
          setSuggestionState({
            key,
            items: [
              ...new Set(
                data.suggestions.filter(
                  (item): item is string => typeof item === "string",
                ),
              ),
            ].slice(0, 5),
          });
        })
        .catch(() => {});
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, language, word]);

  if (language === "en" || !word || !suggestions.length) return null;
  const langName =
    videoLanguages.find((item) => item.id === language)?.name ?? "";
  return (
    <div
      className={styles.transliterationSuggestions}
      role="group"
      aria-label={`${langName} suggestions`}
    >
      {suggestions.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          lang={language}
          className={styles.transliterationSuggestion}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSelect(word, suggestion)}
        >
          {suggestion}
        </button>
      ))}
    </div>
  );
}

export default function VideoEditor({
  url,
  initial,
  initialLanguage = "en",
  initialFontStyle = "template",
  remember,
  retry,
  addToCart,
}: {
  url: string;
  initial?: Values;
  initialLanguage?: VideoLanguage;
  initialFontStyle?: VideoFontStyle;
  remember: (next: Values) => void;
  retry: () => void;
  addToCart: (
    values: Values,
    language: VideoLanguage,
    fontStyle: VideoFontStyle,
  ) => Promise<void>;
}) {
  const [edited, setEdited] = useState<Values>(initial ?? {});
  const [step, setStep] = useState(0);
  const [previewExpanded, setPreviewExpanded] = useState(true);
  const [fontStyle, setFontStyle] = useState<VideoFontStyle>(initialFontStyle);
  const [language, setLanguage] = useState<VideoLanguage>(initialLanguage);
  const [cartState, setCartState] = useState<
    "idle" | "saving" | "added" | "error"
  >("idle");
  const [cartMessage, setCartMessage] = useState("");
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
    fontStyle,
    language,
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
  const checkFit = useMemo(
    () => layout && createFitCheck(layout, fontStyle, language),
    [layout, fontStyle, language],
  );
  const oversized = useMemo(() => checkFit?.(fields), [checkFit, fields]);
  const styleStep = step === 0;
  const active = groups[step - 1];
  const reviewing = !!form && step === groups.length + 1;
  const steps = ["Font style", ...groups.map(([group]) => group), "Review"];
  const problem = (f: EditorField) =>
    f.required && !fields[f.id].trim()
      ? "This field is required."
      : oversized?.has(f.id)
        ? "Shorten this text to fit the scene."
        : "";
  const issue = groups.findIndex(([, list]) => list.some((f) => problem(f)));
  const stepComplete = (index: number) =>
    index === 0
      ? step > 0
      : index <= groups.length &&
        index < step &&
        !groups[index - 1][1].some((f) => problem(f));
  const templateFont = layout?.layers[0]
    ? layout.fonts.get(layout.layers[0].font)
    : undefined;
  const usedFontStyles = useMemo(() => {
    if (!layout) return [];
    const seen = new Set<string>();
    return layout.layers.flatMap((layer, index) => {
      const font = layout.fonts.get(layer.font);
      if (!font || seen.has(font.family)) return [];
      seen.add(font.family);
      const title = layer.font
        .split(/[._-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
      return [
        {
          id: `font:${layer.font}`,
          title: title || `Invitation font ${index + 1}`,
          description: "Font used in this invitation",
          family: font.family,
          weight: font.weight,
        },
      ];
    });
  }, [layout]);
  const fontStyles = useMemo(
    () => [
      {
        id: "template",
        title: "Template style",
        description: "Keep the original lettering",
        family: templateFont?.family ?? "Georgia, serif",
        weight: templateFont?.weight ?? 400,
      },
      ...(language === "en"
        ? usedFontStyles.slice(0, 4)
        : scriptFontStyles(language)),
    ],
    [language, templateFont, usedFontStyles],
  );
  const selectedLanguage =
    videoLanguages.find((choice) => choice.id === language) ??
    videoLanguages[0];
  const selectedFontStyle =
    fontStyles.find((choice) => choice.id === fontStyle) ?? fontStyles[0];
  const fontSample = {
    en: "Aa & Bb",
    ta: "அ ஆ கா",
    hi: "अ आ का",
    te: "అ ఆ కా",
    kn: "ಅ ಆ ಕಾ",
    ml: "അ ആ കാ",
  }[language];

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
    if (window.matchMedia("(max-width: 600px)").matches)
      setPreviewExpanded(true);
    if (index > 0 && groups[index - 1])
      jump({ field: groups[index - 1][1][0].id });
    else video.current?.pause();
    requestAnimationFrame(() => {
      if (!scroll.current?.contains(document.activeElement))
        heading.current?.focus({ preventScroll: true });
      nav.current
        ?.querySelector('[aria-current="step"]')
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
  async function saveToCart() {
    setCartState("saving");
    setCartMessage("");
    try {
      await addToCart(fields, language, fontStyle);
      setCartState("added");
      setCartMessage("Added to your cart.");
    } catch (error) {
      setCartState("error");
      setCartMessage(
        error instanceof Error
          ? error.message
          : "Could not add this video to your cart.",
      );
    }
  }
  if (failed || layout === null || (layout && !form))
    return (
      <div className={styles.body} lang={language}>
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
    <div
      className={styles.body}
      lang={language}
      data-preview={previewExpanded ? "expanded" : "compact"}
    >
      <div className={styles.media}>
        <div className={styles.previewDock}>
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
          <button
            className={styles.previewToggle}
            type="button"
            aria-label={
              previewExpanded
                ? "Minimize video preview"
                : "Expand video preview"
            }
            aria-expanded={previewExpanded}
            onClick={() => setPreviewExpanded((expanded) => !expanded)}
          >
            <span className={styles.previewPrompt}>
              {previewExpanded ? "Minimize" : "Expand to watch"}
            </span>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {previewExpanded ? (
                <path d="m5 12 5-5 5 5" />
              ) : (
                <path d="m5 8 5 5 5-5" />
              )}
            </svg>
          </button>
        </div>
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
            else if (issue >= 0) move(issue + 1);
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
                data-complete={stepComplete(i)}
                onClick={() => move(i)}
              >
                <span className={styles.stepMarker} aria-hidden="true">
                  {stepComplete(i) ? "✓" : String(i + 1).padStart(2, "0")}
                </span>
                <span className={styles.stepLabel}>{label}</span>
              </button>
            ))}
          </nav>
          <div
            key={step}
            className={styles.scroll}
            ref={scroll}
            onScroll={(event) => {
              if (!window.matchMedia("(max-width: 600px)").matches) return;
              const top = event.currentTarget.scrollTop;
              if (top <= 2) setPreviewExpanded(true);
              else if (top > 28) setPreviewExpanded(false);
            }}
          >
            <div
              className={styles.selectionSummary}
              aria-label={`Language: ${selectedLanguage.name}. Font style: ${selectedFontStyle.title}.`}
            >
              <span className={styles.selectionItem}>
                <small>Language</small>
                <strong lang={selectedLanguage.id}>
                  {selectedLanguage.label}
                </strong>
              </span>
              <span className={styles.selectionDivider} aria-hidden="true">
                ·
              </span>
              <span className={styles.selectionItem}>
                <small>Font</small>
                <strong>{selectedFontStyle.title}</strong>
              </span>
              {!styleStep && (
                <button type="button" onClick={() => move(0)}>
                  Change
                </button>
              )}
            </div>
            <div className={styles.title}>
              <h3 tabIndex={-1} ref={heading}>
                {styleStep
                  ? "Font style"
                  : reviewing
                    ? "Review your invitation"
                    : active?.[0]}
              </h3>
              <span>
                Step {step + 1} of {steps.length}
              </span>
            </div>
            <p className={styles.hint}>
              {styleStep
                ? "Choose a language and font for your video."
                : reviewing
                  ? "Check each detail before playing your personalised preview."
                  : "Select a field to see it in the video. Your edits appear live."}
            </p>
            {styleStep ? (
              <>
                <section
                  className={styles.languageSection}
                  aria-label="Language"
                >
                  <h4>Language</h4>
                  <p>Used throughout the video.</p>
                  <div
                    className={styles.languageGrid}
                    role="group"
                    aria-label="Choose video language"
                  >
                    {videoLanguages.map((choice) => (
                      <button
                        key={choice.id}
                        type="button"
                        lang={choice.id}
                        aria-pressed={language === choice.id}
                        onClick={() => {
                          const nextStyles =
                            choice.id === "en"
                              ? usedFontStyles
                              : scriptFontStyles(choice.id);
                          if (
                            choice.id !== language &&
                            fontStyle !== "template" &&
                            !nextStyles.some((style) => style.id === fontStyle)
                          )
                            setFontStyle("template");
                          setLanguage(choice.id);
                        }}
                      >
                        <span>{choice.label}</span>
                        {choice.id !== "en" && <small>{choice.name}</small>}
                      </button>
                    ))}
                  </div>
                </section>
                <section className={styles.fontStyles} aria-label="Font style">
                  <h4>Font style</h4>
                  <div
                    className={styles.fontStyleGrid}
                    role="group"
                    aria-label="Choose a font style"
                  >
                    {fontStyles.map((choice) => (
                      <button
                        type="button"
                        key={choice.id}
                        className={styles.fontStyleCard}
                        data-template-default={
                          choice.id === "template" ? "true" : undefined
                        }
                        aria-pressed={fontStyle === choice.id}
                        onClick={() => setFontStyle(choice.id)}
                      >
                        <span
                          className={styles.fontStyleSample}
                          style={{
                            fontFamily: [
                              choice.family,
                              choice.id === "template"
                                ? videoLanguageFont[language]
                                : undefined,
                            ]
                              .filter(Boolean)
                              .join(", "),
                            fontWeight: choice.weight,
                          }}
                          lang={language}
                          aria-hidden="true"
                        >
                          {fontSample}
                        </span>
                        <strong>{choice.title}</strong>
                        <small>{choice.description}</small>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            ) : active ? (
              <div className={styles.fields}>
                {active[1].map((f) => {
                  const warning = problem(f);
                  return (
                    <div className={styles.field} key={f.id}>
                      <label htmlFor={"video-field-" + f.id}>
                        <span>
                          {f.label}
                          {!f.required && <small>Optional</small>}
                        </span>
                        <input
                          id={"video-field-" + f.id}
                          required={f.required}
                          type={
                            f.type === "date" || f.type === "time"
                              ? f.type
                              : "text"
                          }
                          maxLength={f.type === "character" ? 1 : 100}
                          value={fields[f.id]}
                          aria-invalid={!!warning}
                          aria-describedby={
                            warning ? "error-" + f.id : undefined
                          }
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
                      </label>
                      {f.type !== "date" && f.type !== "time" && (
                        <TransliterationSuggestions
                          value={fields[f.id]}
                          language={language}
                          onSelect={(word, replacement) => {
                            const value = fields[f.id];
                            const next =
                              value.slice(0, value.length - word.length) +
                              replacement;
                            jump({ field: f.id });
                            update({ ...edited, [f.id]: next });
                          }}
                        />
                      )}
                      {warning && (
                        <small className={styles.warning} id={"error-" + f.id}>
                          {warning}
                        </small>
                      )}
                    </div>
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
                        onClick={() => move(i + 1)}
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
                            {problem(f) || display(f, fields[f.id], language)}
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
              <span>
                {reviewing
                  ? issue >= 0
                    ? "Check details"
                    : "Play from start"
                  : step === 0
                    ? `Next: ${groups[0]?.[0] ?? "Review"}`
                    : step === groups.length
                      ? "Review invitation"
                      : "Next"}
              </span>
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
            {reviewing && issue < 0 && (
              <button
                type="button"
                className={`${styles.primary} ${styles.cartAction}`}
                disabled={cartState === "saving"}
                onClick={() => void saveToCart()}
              >
                {cartState === "saving"
                  ? "Adding…"
                  : cartState === "added"
                    ? "Add again"
                    : "Add to cart"}
              </button>
            )}
          </div>
          {cartMessage && (
            <p role={cartState === "error" ? "alert" : "status"}>
              {cartMessage}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
