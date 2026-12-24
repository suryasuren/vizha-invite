"use client";
// The Languages part of "Review & publish": the AI drafts each language,
// the admin compares it page by page and line by line with the original,
// fixes what needs fixing and approves each language with its card image.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminAPI, errorMessage } from "./api";
import {
  LANGUAGE_LABELS,
  lineStatus,
} from "../personalization/translation-review.js";
import {
  cardImage,
  fitLayers,
  languageDocument,
  pageMarkup,
  registerTemplateFonts,
  translationFonts,
  PREVIEW_CSS,
  type Doc,
  type Layers,
} from "./translation-preview";

type Row = {
  id: string;
  label: string;
  role: string;
  method: string;
  source: string;
  text: string | null;
  backTranslation: string;
  verdict: string;
  reason: string;
  flags: string[];
};
export type LanguageState = {
  base: string;
  rows: Row[];
  layers: Layers;
  approved: boolean;
  approvedBy: { id: string; email: string } | null;
  approvedAt: string | null;
  cover: string | null;
  translatedAt: string;
  updatedAt: string;
};
type Job = {
  id: string;
  language: string;
  state: "queued" | "running" | "done" | "failed";
  attempts: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
};
type Status = {
  revision: string;
  languages: Record<string, LanguageState>;
  jobs: Record<string, Job>;
};
export type TranslationData = Status & {
  from: string;
  occasion: string;
  document: Doc;
};
type Work = {
  layers: Layers;
  overflow: string[];
  dirty: boolean;
  fitting: boolean;
};
const POLL_MS = 4000;
const label = (language: string) =>
  LANGUAGE_LABELS[language as keyof typeof LANGUAGE_LABELS] || language;
const active = (job?: Job) =>
  job?.state === "queued" || job?.state === "running";

/** Lines that block approval, and lines to read, for one language. */
function counts(
  state: LanguageState,
  work: Work | undefined,
  language: string,
) {
  let red = 0,
    amber = 0,
    edited = 0;
  for (const row of state.rows) {
    const text = work?.layers[row.id]?.text ?? row.text ?? row.source;
    const status = lineStatus(row, text, language);
    if (status.tone === "red" || work?.overflow.includes(row.id)) red++;
    else if (status.tone === "amber") amber++;
    else if (status.tone === "edited") edited++;
  }
  return { red, amber, edited, total: state.rows.length };
}

function findLayer(doc: Doc, id: string) {
  for (const page of [doc, ...doc.pages])
    for (const layer of page.layers) if (layer.id === id) return layer;
  return undefined;
}

/**
 * The review state of every language of one template: loads it, follows
 * translation jobs until they finish, fits translated wording and saves the
 * admin's changes and approvals.
 */
export function useTranslations(templateId: string) {
  const base = `/api/admin/templates/${templateId}/translations/`;
  const [data, setData] = useState<TranslationData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [work, setWork] = useState<Record<string, Work>>({});
  const [saving, setSaving] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fonts = useRef<Record<string, { name: string; src: string }[]>>({});
  const dataRef = useRef<TranslationData | null>(null);
  dataRef.current = data;

  const refit = useCallback(
    async (language: string, layers: Layers, ids: string[]) => {
      const current = dataRef.current;
      if (!current) throw Error("The template is not loaded.");
      setWork((w) => ({
        ...w,
        [language]: { ...w[language], fitting: true },
      }));
      try {
        fonts.current[language] ||= await translationFonts(language);
        const fitted = await fitLayers(
          current.document,
          language,
          layers,
          ids,
          fonts.current[language],
        );
        setWork((w) => {
          // A newer edit arrived while fitting: keep its wording.
          const latest = w[language]?.layers || layers;
          const merged: Layers = {};
          for (const [id, value] of Object.entries(latest))
            merged[id] =
              value.text === layers[id]?.text && ids.includes(id)
                ? fitted.layers[id]
                : value;
          return {
            ...w,
            [language]: {
              ...w[language],
              layers: merged,
              overflow: [...fitted.overflow],
              fitting: false,
            },
          };
        });
      } catch (error) {
        setWork((w) => ({
          ...w,
          [language]: { ...w[language], fitting: false },
        }));
        setErrors((e) => ({ ...e, [language]: errorMessage(error) }));
      }
    },
    [],
  );

  /** Shows a language's saved state; wording never fitted is fitted now. */
  const adopt = useCallback(
    (language: string, state: LanguageState, doc: Doc) => {
      const layers = structuredClone(state.layers);
      const sources = new Map(state.rows.map((r) => [r.id, r]));
      const ids = Object.keys(layers).filter(
        (id) =>
          layers[id].size === undefined &&
          (layers[id].text !== sources.get(id)?.source ||
            layers[id].font !== findLayer(doc, id)?.font),
      );
      setWork((w) => ({
        ...w,
        [language]: { layers, overflow: [], dirty: false, fitting: true },
      }));
      void refit(language, layers, ids);
    },
    [refit],
  );

  /** Takes in new server state: finished translations replace the draft. */
  const receive = useCallback(
    (status: Status) => {
      const current = dataRef.current;
      if (!current) return;
      const next = { ...current, ...status };
      dataRef.current = next;
      setData(next);
      for (const [language, state] of Object.entries(status.languages))
        if (current.languages[language]?.translatedAt !== state.translatedAt)
          adopt(language, state, current.document);
    },
    [adopt],
  );

  useEffect(() => {
    let live = true;
    adminAPI<TranslationData>(
      base,
      "GET",
      undefined,
      undefined,
      60000,
      32 * 1024 * 1024,
    )
      .then(async (result) => {
        if (!live) return;
        await registerTemplateFonts(result.document);
        // Fitting reads the template through the ref: set it first.
        dataRef.current = result;
        setData(result);
        for (const [language, state] of Object.entries(result.languages))
          adopt(language, state, result.document);
      })
      .catch((error) => live && setLoadError(errorMessage(error)));
    return () => {
      live = false;
    };
  }, [base, adopt]);

  // While any translation is queued or running, follow it.
  const following = Object.values(data?.jobs || {}).some(active);
  useEffect(() => {
    if (!following) return;
    let live = true;
    const timer = setInterval(() => {
      adminAPI<Status>(base + "status/")
        .then((status) => live && receive(status))
        .catch(() => {});
    }, POLL_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [base, following, receive]);

  const translate = useCallback(
    async (language: string) => {
      setErrors((e) => ({ ...e, [language]: "" }));
      try {
        const job = await adminAPI<Job>(base, "POST", { language });
        const current = dataRef.current;
        if (current)
          receive({ ...current, jobs: { ...current.jobs, [language]: job } });
      } catch (error) {
        setErrors((e) => ({ ...e, [language]: errorMessage(error) }));
      }
    },
    [base, receive],
  );

  const edit = useCallback((language: string, id: string, text: string) => {
    setWork((w) => {
      const current = w[language];
      if (!current) return w;
      const layers = {
        ...current.layers,
        [id]: { ...current.layers[id], text },
      };
      return { ...w, [language]: { ...current, layers, dirty: true } };
    });
  }, []);

  const save = useCallback(
    async (language: string, approved: boolean) => {
      const current = dataRef.current;
      const state = current?.languages[language];
      const layers = work[language]?.layers;
      if (!current || !state || !layers) return;
      setSaving((b) => ({
        ...b,
        [language]: approved ? "approving" : "saving",
      }));
      setErrors((e) => ({ ...e, [language]: "" }));
      try {
        let cover: { sha256: string; base64: string } | undefined;
        if (approved) {
          const doc = languageDocument(
            current.document,
            language,
            layers,
            fonts.current[language] || [],
          );
          if (!doc) throw Error("This language could not be rendered.");
          const image = await cardImage(doc);
          URL.revokeObjectURL(image.url);
          cover = { sha256: image.sha256, base64: image.base64 };
        }
        const result = await adminAPI<{
          language: string;
          state: LanguageState;
        }>(
          base,
          "PUT",
          {
            language,
            updatedAt: state.updatedAt,
            layers,
            approved,
            ...(cover ? { cover } : {}),
          },
          undefined,
          120000,
        );
        const latest = dataRef.current!;
        const next = {
          ...latest,
          languages: { ...latest.languages, [language]: result.state },
        };
        dataRef.current = next;
        setData(next);
        setWork((w) => ({
          ...w,
          [language]: { ...w[language], dirty: false },
        }));
      } catch (error) {
        setErrors((e) => ({ ...e, [language]: errorMessage(error) }));
      } finally {
        setSaving((b) => ({ ...b, [language]: "" }));
      }
    },
    [base, work],
  );

  // Busy: a job under way, or a save. Errors: the admin's last action, or
  // the latest job when it failed after the shown translation.
  const busy: Record<string, string> = { ...saving };
  const shownErrors: Record<string, string> = { ...errors };
  for (const [language, job] of Object.entries(data?.jobs || {})) {
    if (active(job)) busy[language] = "translating";
    const shown = data?.languages[language]?.translatedAt || "";
    if (
      job.state === "failed" &&
      job.error &&
      (job.finishedAt || "") > shown &&
      !shownErrors[language]
    )
      shownErrors[language] = job.error;
  }
  return {
    data,
    loadError,
    work,
    busy,
    errors: shownErrors,
    fonts,
    translate,
    edit,
    refit,
    save,
  };
}
export type Translations = ReturnType<typeof useTranslations>;

/** Languages approved for exactly what is shown: these are published. */
export function approvedLanguages(t: Translations) {
  if (!t.data) return [];
  return Object.entries(t.data.languages)
    .filter(([l, s]) => s.approved && !t.work[l]?.dirty)
    .map(([l]) => l);
}

export function languageChip(t: Translations, language: string) {
  const state = t.data?.languages[language];
  if (t.busy[language] === "translating")
    return { tone: "busy", text: "Translating…" };
  if (!state) return { tone: "none", text: "Not translated" };
  if (state.approved && !t.work[language]?.dirty)
    return { tone: "green", text: "Approved" };
  const c = counts(state, t.work[language], language);
  return c.red
    ? { tone: "red", text: `${c.red} to fix` }
    : { tone: "amber", text: "Ready to approve" };
}

export function LanguagePanel({
  t,
  language,
  canReview,
}: {
  t: Translations;
  canReview: boolean;
  language: string;
}) {
  const data = t.data!;
  const state = data.languages[language];
  const work = t.work[language];
  const busy = t.busy[language] || "";
  // The confirmation covers exactly what was on screen: any edit or refit
  // (a new `work`) or a change of approval clears it.
  const [checkedFor, setCheckedFor] = useState<unknown>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const name = label(language),
    from = label(data.from);

  const original = useMemo(() => {
    const doc = languageDocument(data.document, data.from, null, []);
    return doc ? pageMarkup(doc) : [];
  }, [data.document, data.from]);
  const translated = useMemo(() => {
    if (!work) return [];
    const doc = languageDocument(
      data.document,
      language,
      work.layers,
      t.fonts.current[language] || [],
    );
    return doc ? pageMarkup(doc) : [];
    // Fonts arrive with the first fit, which also updates `work`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.document, language, work]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const checked = !!work && checkedFor === work && !state?.approved;
  const setChecked = (value: boolean) => setCheckedFor(value ? work : null);

  if (!state && !canReview)
    return <p className="admin-muted">{name} has not been translated yet.</p>;
  if (!state)
    return (
      <div className="admin-lang-empty">
        <p>
          {name} has not been translated yet. The AI translates every line from{" "}
          {from}, spells names once and uses them everywhere, translates the
          meaning back into English without seeing the original, and compares
          the two. You then check every line and page before approving.
        </p>
        <button
          className="admin-primary"
          disabled={busy === "translating"}
          onClick={() => t.translate(language)}
        >
          {busy === "translating"
            ? `Translating ${name}… (1–3 minutes; you may close this window)`
            : `Translate to ${name}`}
        </button>
        {t.errors[language] && (
          <p role="alert" className="admin-error">
            {t.errors[language]}
          </p>
        )}
      </div>
    );

  const c = counts(state, work, language);
  const approved = state.approved && !work?.dirty;
  const canApprove =
    !!work && !work.fitting && !busy && c.red === 0 && checked && !approved;
  const onEdit = (id: string, text: string) => {
    t.edit(language, id, text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const layers = t.work[language]?.layers;
      if (layers)
        void t.refit(language, { ...layers, [id]: { ...layers[id], text } }, [
          id,
        ]);
    }, 600);
  };

  return (
    <div className="admin-lang-panel">
      <div className="admin-lang-summary">
        <p>
          <strong>{c.total} lines</strong> ·{" "}
          <span className="admin-tone-green">
            {c.total - c.red - c.amber - c.edited} ready
          </span>{" "}
          · <span className="admin-tone-amber">{c.amber} to read</span> ·{" "}
          <span className="admin-tone-edited">{c.edited} edited by you</span> ·{" "}
          <span className="admin-tone-red">{c.red} to fix</span>
          {work?.fitting && (
            <span className="admin-muted"> · Fitting text…</span>
          )}
        </p>
        {canReview && (
          <button
            className="admin-secondary"
            disabled={!!busy}
            onClick={() => {
              if (
                !work?.dirty ||
                window.confirm(
                  `Translate ${name} again? Your changes to ${name} will be replaced.`,
                )
              )
                void t.translate(language);
            }}
          >
            {busy === "translating" ? "Translating…" : "Translate again"}
          </button>
        )}
      </div>

      <style>{PREVIEW_CSS}</style>
      <div
        className="admin-lang-pages"
        role="region"
        aria-label={`${from} and ${name} pages`}
        tabIndex={0}
      >
        <figure>
          <figcaption>{from} · original</figcaption>
          {original.map((markup, i) => (
            <div
              key={i}
              className="admin-lang-page"
              aria-label={`${from} page ${i + 1}`}
              dangerouslySetInnerHTML={{ __html: markup }}
            />
          ))}
        </figure>
        <figure lang={language}>
          <figcaption>{name}</figcaption>
          {translated.map((markup, i) => (
            <div
              key={i}
              className="admin-lang-page"
              aria-label={`${name} page ${i + 1}`}
              dangerouslySetInnerHTML={{ __html: markup }}
            />
          ))}
        </figure>
      </div>

      <div
        className="admin-lang-table"
        role="region"
        aria-label={`${name} lines`}
        tabIndex={0}
      >
        <table>
          <thead>
            <tr>
              <th scope="col">Line</th>
              <th scope="col">{from}</th>
              <th scope="col">{name}</th>
              <th scope="col">Meaning, back in English</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((row) => {
              const text = work?.layers[row.id]?.text ?? row.text ?? row.source;
              const status = lineStatus(row, text, language);
              const overflow = work?.overflow.includes(row.id);
              const tone = overflow ? "red" : status.tone;
              return (
                <tr key={row.id} className={`admin-line-${tone}`}>
                  <td className="admin-muted">{row.label}</td>
                  <td lang={data.from}>{row.source}</td>
                  <td>
                    <textarea
                      lang={language}
                      aria-label={`${name} wording for ${row.label}`}
                      value={text}
                      rows={Math.max(1, text.split("\n").length)}
                      readOnly={!canReview}
                      disabled={!!busy || !work}
                      onChange={(e) => onEdit(row.id, e.target.value)}
                    />
                  </td>
                  <td>
                    {status.edited
                      ? "Edited by you. The AI check no longer applies: read it carefully."
                      : row.backTranslation ||
                        (row.method === "glossary"
                          ? "Approved glossary wording"
                          : row.method === "fixed"
                            ? "Exact rule (dates, times)"
                            : row.method === "keep"
                              ? "Kept as uploaded"
                              : "")}
                  </td>
                  <td>
                    <span className={`admin-badge admin-badge-${tone}`}>
                      {tone === "red"
                        ? "Fix this"
                        : tone === "amber"
                          ? "Read wording"
                          : tone === "edited"
                            ? "Edited"
                            : row.verdict === "match"
                              ? "Meaning matches"
                              : "Ready"}
                    </span>
                    {[
                      ...status.issues,
                      ...(overflow
                        ? ["Does not fit its box: shorten the wording"]
                        : []),
                    ].map((issue) => (
                      <div key={issue} className="admin-line-issue">
                        {issue}
                      </div>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {t.errors[language] && (
        <p role="alert" className="admin-error">
          {t.errors[language]}
        </p>
      )}
      {canReview && (
        <div className="admin-lang-approve">
          {approved ? (
            <>
              <p className="admin-tone-green">
                <strong>{name} is approved</strong>
                {state.approvedBy &&
                  ` by ${state.approvedBy.email} on ${new Date(state.approvedAt!).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`}
                . It is published with this invitation.
              </p>
              <button
                className="admin-secondary"
                disabled={!!busy}
                onClick={() => t.save(language, false)}
              >
                Withdraw approval
              </button>
            </>
          ) : (
            <>
              <label className="admin-review-confirm">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!!busy || c.red > 0}
                  onChange={(e) => setChecked(e.target.checked)}
                />
                I have read every line and both previews. The {name} version is
                correct and ready for customers.
              </label>
              <div className="admin-lang-actions">
                <button
                  className="admin-secondary"
                  disabled={!!busy || !work?.dirty}
                  onClick={() => t.save(language, false)}
                >
                  {busy === "saving" ? "Saving…" : "Save draft"}
                </button>
                <button
                  className="admin-primary"
                  disabled={!canApprove}
                  onClick={() => t.save(language, true)}
                >
                  {busy === "approving" ? "Approving…" : `Approve ${name}`}
                </button>
              </div>
              {c.red > 0 && (
                <p className="admin-muted">
                  Fix the {c.red === 1 ? "line" : `${c.red} lines`} marked “Fix
                  this” before approving.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
