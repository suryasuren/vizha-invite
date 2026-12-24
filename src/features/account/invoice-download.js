import { readResponseBytes } from "@/lib/browser/response-body.js";
import { invoiceFilenameFromDisposition } from "@/lib/invoice-filename.js";
import { notify } from "@/lib/notifications";

const invoiceLinks = 'a[download][href^="/downloads/invoices/"]';

async function downloadPDF(scope, url) {
  const signal = AbortSignal.any([scope.signal, AbortSignal.timeout(30000)]);
  const response = await scope.fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    signal,
  });
  const filename = invoiceFilenameFromDisposition(
    response.headers.get("content-disposition"),
  );
  if (
    !response.ok ||
    !filename ||
    response.headers.get("content-type")?.split(";")[0] !== "application/pdf"
  ) {
    void response.body?.cancel().catch(() => {});
    throw new Error("Invalid invoice response.");
  }
  const bytes = await readResponseBytes(response, 16 * 1024 * 1024, signal);
  signal.throwIfAborted();
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-")
    throw new Error("Invalid invoice PDF.");

  const file = scope.createObjectURL(
    new Blob([bytes], { type: "application/pdf" }),
  );
  const save = document.createElement("a");
  save.href = file;
  save.download = filename;
  scope.setTimeout(() => scope.revokeObjectURL(file), 30000);
  save.click();
}

export function initializeInvoiceDownloads(scope) {
  const pending = new Set();
  // The same invoice can appear in both panels, and filtering replaces cards.
  function sync() {
    for (const link of scope.querySelectorAll(invoiceLinks)) {
      if (pending.has(link.href)) {
        link.setAttribute("aria-busy", "true");
        link.setAttribute("aria-disabled", "true");
      } else {
        link.removeAttribute("aria-busy");
        link.removeAttribute("aria-disabled");
      }
    }
  }
  scope.listen(scope.querySelector(".account-page"), "click", async (event) => {
    const link = event.target.closest(invoiceLinks);
    if (!link || event.defaultPrevented || event.button !== 0) return;
    event.preventDefault();
    const url = link.href;
    if (pending.has(url)) return;
    pending.add(url);
    sync();
    try {
      await downloadPDF(scope, url);
    } catch {
      if (!scope.disposed)
        notify("Couldn’t download your invoice. Please try again.");
    } finally {
      pending.delete(url);
      if (!scope.disposed) sync();
    }
  });
  return sync;
}
