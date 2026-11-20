/** Bound decoded bytes, including compressed responses and bodies without Content-Length. */
export async function readResponseBytes(response, maxBytes, signal) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Missing response body.");
  const chunks = [];
  let size = 0;
  const abort = () => void reader.cancel().catch(() => {});
  signal.addEventListener("abort", abort, { once: true });
  try {
    signal.throwIfAborted();
    // Encoded Content-Length cannot measure the decoded stream; always count it.
    const length = response.headers.get("content-length");
    if (length && /^\d+$/.test(length) && Number(length) > maxBytes)
      throw new Error("Response exceeds its limit.");
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error("Response exceeds its limit.");
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  } finally {
    signal.removeEventListener("abort", abort);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function decodeResponseText(bytes) {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
