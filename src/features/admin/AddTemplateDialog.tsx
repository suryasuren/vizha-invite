"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { adminAPI, errorMessage, retryable } from "./api";
import {
  TEMPLATE_CHUNK_BYTES,
  TEMPLATE_MAX_BYTES,
  type Category,
  type TemplateList,
} from "./contracts";

type Upload = { id: string; state: string; parts: number[] };
const PART_ATTEMPTS = 5;
/** Waits, ending early (as an abort) when the upload is cancelled. */
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}
export function AddTemplateDialog({
  categories,
  pending,
  onClose,
  onSaved,
}: {
  categories: Category[];
  pending: TemplateList["pending"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(""),
    [price, setPrice] = useState(""),
    [category, setCategory] = useState("");
  const [file, setFile] = useState<File | null>(null),
    [error, setError] = useState("");
  const [resuming, setResuming] = useState(false);
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [started, setStarted] = useState(false),
    [retrying, setRetrying] = useState(0);
  const id = useRef<string>(""),
    controller = useRef<AbortController | null>(null);
  const metadata = useRef<object | null>(null),
    created = useRef(false);
  useEffect(() => {
    const node = dialog.current!,
      previous = document.activeElement as HTMLElement | null;
    node.showModal();
    node.querySelector<HTMLInputElement>('input[name="templateName"]')?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      controller.current?.abort();
      node.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  const fingerprint = useRef("");
  async function choose(next: File | undefined) {
    setError("");
    if (!next) return;
    if (
      !/\.psd$/i.test(next.name) ||
      next.size < 30 ||
      next.size > TEMPLATE_MAX_BYTES
    ) {
      setFile(null);
      setError("Choose a Photoshop .psd file, up to 300 MiB.");
      return;
    }
    setFile(next);
    setBusy(true);
    setProgress(0);
    const abort = new AbortController();
    controller.current = abort;
    try {
      // Keep only a slice in memory, even for a 300 MiB file.
      const { sha256 } = await import("@noble/hashes/sha2.js");
      const hash = sha256.create();
      for (let offset = 0; offset < next.size; offset += TEMPLATE_CHUNK_BYTES) {
        abort.signal.throwIfAborted();
        hash.update(
          new Uint8Array(
            await next
              .slice(offset, offset + TEMPLATE_CHUNK_BYTES)
              .arrayBuffer(),
          ),
        );
        setProgress(
          Math.floor(
            (100 * Math.min(next.size, offset + TEMPLATE_CHUNK_BYTES)) /
              next.size,
          ),
        );
      }
      fingerprint.current = Array.from(hash.digest(), (n) =>
        n.toString(16).padStart(2, "0"),
      ).join("");
      const match = pending.find(
        (p) => p.state === "uploading" && p.sha256 === fingerprint.current,
      );
      if (match) {
        id.current = match.id;
        setName(match.name);
        const originalPrice = (match.unitAmount / 100).toFixed(2);
        setPrice(originalPrice);
        setCategory(match.categoryId);
        metadata.current = {
          id: match.id,
          name: match.name,
          price: originalPrice,
          categoryId: match.categoryId,
          filename: match.filename,
          bytes: next.size,
          sha256: match.sha256,
        };
        setStarted(true);
        setResuming(true);
      }
    } catch {
      setFile(null);
      setError("Unable to check this file. Choose the PSD again.");
    } finally {
      setProgress(0);
      setBusy(false);
    }
  }
  function close() {
    // Closing a dialog never implies deleting an upload, even on timeout.
    if (!busy) onClose();
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!file) {
      setError("Choose a PSD file to upload.");
      fileInput.current?.focus();
      return;
    }
    setBusy(true);
    setError("");
    controller.current = new AbortController();
    const signal = controller.current.signal;
    try {
      if (!id.current) id.current = crypto.randomUUID();
      metadata.current ||= {
        id: id.current,
        name: name.trim(),
        price,
        categoryId: category,
        filename: file.name,
        bytes: file.size,
        sha256: fingerprint.current,
      };
      setStarted(true);
      const upload = await adminAPI<Upload>(
        "/api/admin/templates/",
        "POST",
        metadata.current,
        signal,
      );
      created.current = true;
      if (upload.state !== "complete") {
        const parts = Math.ceil(file.size / TEMPLATE_CHUNK_BYTES);
        for (let part = 0; part < parts; part++) {
          if (!upload.parts.includes(part)) {
            const bytes = new Uint8Array(
              await file
                .slice(
                  part * TEMPLATE_CHUNK_BYTES,
                  (part + 1) * TEMPLATE_CHUNK_BYTES,
                )
                .arrayBuffer(),
            );
            const hash = await crypto.subtle.digest("SHA-256", bytes);
            const sha256 = Array.from(new Uint8Array(hash), (n) =>
              n.toString(16).padStart(2, "0"),
            ).join("");
            let binary = "";
            for (let i = 0; i < bytes.length; i += 8192)
              binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
            const body = { base64: btoa(binary), sha256 };
            // A part is safe to resend: the server accepts the same bytes
            // again. Temporary failures retry on their own with growing
            // pauses, so a slow connection does not need manual retries.
            for (let attempt = 1; ; attempt++) {
              try {
                await adminAPI(
                  `/api/admin/templates/${id.current}/chunks/${part}/`,
                  "PUT",
                  body,
                  signal,
                  90000,
                );
                break;
              } catch (e) {
                if (attempt >= PART_ATTEMPTS || !retryable(e)) throw e;
                setRetrying(attempt);
                await pause(Math.min(2000 * 2 ** (attempt - 1), 15000), signal);
              }
            }
            setRetrying(0);
          }
          setProgress(Math.round(((part + 1) / parts) * 100));
        }
        try {
          await adminAPI(
            `/api/admin/templates/${id.current}/complete/`,
            "POST",
            undefined,
            signal,
            245000,
          );
        } catch (e) {
          // A response can be lost after the server committed the draft.
          if (!retryable(e) || signal.aborted) throw e;
          const saved = await adminAPI<Upload>(
            "/api/admin/templates/",
            "POST",
            metadata.current,
            signal,
          ).catch(() => null);
          if (saved?.state !== "complete") throw e;
        }
      }
      onSaved();
    } catch (e) {
      if (!created.current && !retryable(e)) {
        metadata.current = null;
        id.current = "";
        setStarted(false);
        setResuming(false);
      }
      setRetrying(0);
      setError(errorMessage(e));
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="admin-dialog"
      aria-labelledby="add-template-title"
      aria-describedby="add-template-description"
      onCancel={(e) => {
        e.preventDefault();
        void close();
      }}
    >
      <form onSubmit={submit} aria-busy={busy}>
        <header>
          <div>
            <h2 id="add-template-title">Add template</h2>
            <p id="add-template-description">
              Add an original design to your invitation library.
            </p>
          </div>
          <button
            type="button"
            className="admin-icon-button"
            aria-label="Close add template"
            disabled={busy}
            onClick={close}
          >
            ×
          </button>
        </header>
        <div className="admin-dialog-body">
          <label>
            Template name
            <input
              autoFocus
              name="templateName"
              required
              maxLength={200}
              placeholder="e.g. The Lotus Wedding"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={busy || started}
            />
          </label>
          <div className="admin-form-row">
            <label>
              Price (INR)
              <div className="admin-price-input">
                <span aria-hidden="true">₹</span>
                <input
                  name="price"
                  required
                  inputMode="decimal"
                  pattern="(?:0|[1-9][0-9]{0,6})(?:\.[0-9]{1,2})?"
                  placeholder="249.00"
                  aria-describedby="template-price-help"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  disabled={busy || started}
                />
              </div>
            </label>
            <label>
              Category
              <select
                name="category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={busy || started}
              >
                <option value="" disabled>
                  Select category
                </option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p id="template-price-help" className="admin-field-help">
            Enter an amount between ₹0.01 and ₹10,00,000.
          </p>
          <label className="admin-file-label">
            PSD template
            <span
              className={`admin-file-zone${file ? " has-file" : ""}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy && !started) choose(e.dataTransfer.files[0]);
              }}
            >
              <svg aria-hidden="true" viewBox="0 0 32 32" fill="none">
                <path
                  d="M16 22V7m-6 6 6-6 6 6M6 22v5h20v-5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>
              <strong>
                {file ? file.name : "Choose a PSD file or drop it here"}
              </strong>
              <span>
                {file
                  ? `${(file.size / 1024 / 1024).toFixed(2)} MiB · Photoshop document`
                  : "Photoshop .psd · Up to 300 MiB"}
              </span>
              <input
                ref={fileInput}
                type="file"
                name="psd"
                accept=".psd,image/vnd.adobe.photoshop"
                aria-describedby="template-file-help"
                disabled={busy || started}
                onChange={(e) => choose(e.target.files?.[0])}
              />
            </span>
          </label>
          <p id="template-file-help" className="admin-field-help">
            Your source file stays private. Templates are saved as drafts until
            you prepare, review and publish them from the library.
          </p>
          {busy && (
            <div className="admin-upload-progress">
              <progress
                max={100}
                value={progress}
                aria-label="PSD upload progress"
              />
              <p role="status">
                {!started
                  ? `Checking PSD · ${progress}%`
                  : progress === 100
                    ? "Verifying the stored PSD and scanning for threats…"
                    : retrying
                      ? `Uploading PSD · ${progress}% · Slow connection, retrying automatically (${retrying} of ${PART_ATTEMPTS - 1})`
                      : `Uploading PSD · ${progress}%`}
              </p>
            </div>
          )}
          {error && (
            <p className="admin-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer>
          <button
            type="button"
            className="admin-secondary"
            onClick={close}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            className="admin-primary"
            disabled={busy || categories.length === 0}
          >
            {busy
              ? "Saving…"
              : resuming
                ? "Resume upload"
                : started
                  ? "Retry upload"
                  : "Save template"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
