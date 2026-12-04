"use client";
import { useEffect, useRef, useState } from "react";
import { adminAPI, errorMessage } from "./api";
import type { TemplateRow } from "./contracts";
export function ReviewTemplateDialog({
  template,
  onClose,
  onPublished,
}: {
  template: TemplateRow;
  onClose: () => void;
  onPublished: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [reviewed, setReviewed] = useState(false);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => previous?.focus();
  }, []);
  async function publish() {
    setBusy(true);
    setError("");
    try {
      await adminAPI(`/api/admin/templates/${template.id}/publish/`, "POST", {
        revision: template.revision,
      });
      onPublished();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="admin-review"
      aria-labelledby="review-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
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
          onClick={onClose}
          disabled={busy}
          aria-label="Close template review"
        >
          Close
        </button>
      </header>
      <p>
        This is the editable invitation customers will see. Check the wording,
        artwork and all pages before publishing.
      </p>
      <iframe
        title={`${template.name} editable preview`}
        src={`/api/admin/templates/${template.id}/preview/`}
        sandbox="allow-same-origin"
      />
      <label className="admin-review-confirm">
        <input
          type="checkbox"
          checked={reviewed}
          onChange={(e) => setReviewed(e.target.checked)}
          disabled={busy}
        />
        I have checked the preview and it is ready for customers.
      </label>
      {error && (
        <p role="alert" className="admin-error">
          {error}
        </p>
      )}
      <footer>
        <p>
          Publishing adds this invitation to {template.category} at{" "}
          {new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
          }).format(template.unitAmount / 100)}
          .
        </p>
        <button
          className="admin-primary"
          disabled={busy || !reviewed}
          onClick={publish}
        >
          {busy ? "Publishing…" : "Publish invitation"}
        </button>
      </footer>
    </dialog>
  );
}
