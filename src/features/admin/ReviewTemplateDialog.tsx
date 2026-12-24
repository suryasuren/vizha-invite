"use client";
import { useEffect, useRef, useState } from "react";
import { adminAPI, errorMessage } from "./api";
import type { AdminAccess } from "./access";
import type { TemplateRow } from "./contracts";
import {
  LANGUAGE_LABELS,
  SITE_LANGUAGES,
} from "../personalization/translation-review.js";
import {
  LanguagePanel,
  approvedLanguages,
  languageChip,
  useTranslations,
} from "./TranslationReview";

const label = (language: string) =>
  LANGUAGE_LABELS[language as keyof typeof LANGUAGE_LABELS] || language;

export function ReviewTemplateDialog({
  template,
  access,
  onClose,
  onPublished,
}: {
  template: TemplateRow;
  access: AdminAccess;
  onClose: () => void;
  onPublished: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [reviewed, setReviewed] = useState(false),
    [tab, setTab] = useState("original");
  const t = useTranslations(template.id);
  const from = t.data?.from || "ta";
  const targets = SITE_LANGUAGES.filter((l) => l !== from);
  const approved = approvedLanguages(t);
  const untranslated = t.data
    ? targets.filter((l) => !t.data!.languages[l] && !t.busy[l])
    : [];
  // Translations run on the server and survive closing the dialog; saving
  // and approving happen here and must finish first.
  const saving = Object.values(t.busy).some(
    (state) => state && state !== "translating",
  );
  const unsaved = Object.values(t.work).some((w) => w.dirty);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => previous?.focus();
  }, []);
  function close() {
    if (busy || saving) return;
    if (
      unsaved &&
      !window.confirm("Some language changes are not saved. Close anyway?")
    )
      return;
    onClose();
  }
  async function publish() {
    setBusy(true);
    setError("");
    try {
      await adminAPI(
        `/api/admin/templates/${template.id}/publish/`,
        "POST",
        {
          revision: template.revision,
          ...(approved.length ? { languages: approved } : {}),
        },
        undefined,
        120000,
      );
      onPublished();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }
  const tabs = ["original", ...targets];
  return (
    <dialog
      ref={dialog}
      className="admin-review admin-review-languages"
      aria-labelledby="review-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <div>
          <p>
            {template.code} · {template.category}
          </p>
          <h2 id="review-title">Review {template.name}</h2>
        </div>
        <button
          className="admin-secondary"
          onClick={close}
          disabled={busy}
          aria-label="Close template review"
        >
          Close
        </button>
      </header>

      <div className="admin-lang-bar">
        <div
          className="admin-lang-tabs"
          role="tablist"
          aria-label="Invitation languages"
          onKeyDown={(event) => {
            const step =
              event.key === "ArrowRight"
                ? 1
                : event.key === "ArrowLeft"
                  ? -1
                  : 0;
            if (!step) return;
            const next =
              tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
            setTab(next);
            document.getElementById(`lang-tab-${next}`)?.focus();
          }}
        >
          {tabs.map((id) => {
            const chip =
              id === "original"
                ? {
                    tone: reviewed ? "green" : "none",
                    text: reviewed ? "Checked" : "Original",
                  }
                : languageChip(t, id);
            return (
              <button
                key={id}
                id={`lang-tab-${id}`}
                role="tab"
                aria-selected={tab === id}
                aria-controls="lang-panel"
                tabIndex={tab === id ? 0 : -1}
                className="admin-lang-tab"
                onClick={() => setTab(id)}
              >
                <span>{id === "original" ? label(from) : label(id)}</span>
                <small className={`admin-chip admin-chip-${chip.tone}`}>
                  {chip.text}
                </small>
              </button>
            );
          })}
        </div>
        {access.review && untranslated.length > 0 && (
          <button
            className="admin-secondary"
            onClick={() => untranslated.forEach((l) => void t.translate(l))}
          >
            Translate{" "}
            {untranslated.length === targets.length ? "all" : "the other"}{" "}
            {untranslated.length} languages
          </button>
        )}
      </div>

      <div id="lang-panel" role="tabpanel" aria-labelledby={`lang-tab-${tab}`}>
        {tab === "original" ? (
          <>
            <p>
              This is the editable invitation customers will see in{" "}
              {label(from)}. Check the wording, artwork and all pages before
              publishing.
            </p>
            <iframe
              title={`${template.name} editable preview`}
              src={`/api/admin/templates/${template.id}/preview/`}
              sandbox="allow-same-origin"
            />
            {access.publish && (
              <label className="admin-review-confirm">
                <input
                  type="checkbox"
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                  disabled={busy}
                />
                I have checked the preview and it is ready for customers.
              </label>
            )}
          </>
        ) : t.loadError ? (
          <p role="alert" className="admin-error">
            {t.loadError}
          </p>
        ) : !t.data ? (
          <p className="admin-muted" role="status">
            Loading languages…
          </p>
        ) : (
          <LanguagePanel
            canReview={access.review}
            key={tab}
            t={t}
            language={tab}
          />
        )}
      </div>

      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      {access.publish ? (
        <footer>
          <p>
            Publishing adds this invitation to {template.category} at{" "}
            {new Intl.NumberFormat("en-IN", {
              style: "currency",
              currency: "INR",
            }).format(template.unitAmount / 100)}{" "}
            in <strong>{[from, ...approved].map(label).join(", ")}</strong>.
            {approved.length < targets.length &&
              " Languages that are not approved are not published."}
          </p>
          <button
            className="admin-primary"
            disabled={
              busy || !reviewed || saving || (!access.review && !t.data)
            }
            onClick={publish}
          >
            {busy ? "Publishing…" : "Publish invitation"}
          </button>
        </footer>
      ) : (
        <footer>
          <p>
            Review access · You can check previews and approve translations. A
            publisher can then publish the invitation.
          </p>
        </footer>
      )}
    </dialog>
  );
}
