export class RequestBodyError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function decodeJSONBody(bytes) {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new RequestBodyError("Invalid JSON.", 400);
  }
}

/** Bound the entire body read, including peers that stop sending midway. */
export async function readRequestBody(request, limit, timeoutMs = 15000) {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0
  )
    throw new TypeError("Invalid request body limits.");
  if (Number(request.headers.get("content-length")) > limit)
    throw new RequestBodyError("Request is too large.", 413);
  if (!request.body) throw new RequestBodyError("Missing request body.", 400);
  if (request.signal.aborted)
    throw new RequestBodyError("Request was cancelled.", 400);

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  let timer;
  let abort;
  const interrupted = new Promise((_, reject) => {
    const stop = (error) => {
      reject(error);
      // A broken stream's cancel promise must not extend the request deadline.
      void reader.cancel().catch(() => {});
    };
    timer = setTimeout(
      () => stop(new RequestBodyError("Request body timed out.", 408)),
      timeoutMs,
    );
    abort = () => stop(new RequestBodyError("Request was cancelled.", 400));
    request.signal.addEventListener("abort", abort, { once: true });
    if (request.signal.aborted) abort();
  });
  async function read() {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      if (size > limit || chunks.length >= 65536) {
        void reader.cancel().catch(() => {});
        throw new RequestBodyError("Request is too large.", 413);
      }
      chunks.push(Buffer.from(value));
    }
  }
  try {
    return await Promise.race([read(), interrupted]);
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener("abort", abort);
    reader.releaseLock();
  }
}
