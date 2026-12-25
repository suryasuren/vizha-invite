import { adminAPI, retryable } from "./api";
import { VIDEO_LIMIT, VIDEO_PART, type VideoResult } from "./video-contracts";
const url = "/api/admin/videos/";
export const changeVideo = (body: unknown, signal?: AbortSignal) =>
  adminAPI<VideoResult>(url, "POST", body, signal, 90000);

function base64(data: Uint8Array) {
  const chunks: string[] = [];
  for (let i = 0; i < data.length; i += 16384)
    chunks.push(String.fromCharCode(...data.subarray(i, i + 16384)));
  return btoa(chunks.join(""));
}
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export async function uploadVideo(
  file: File,
  title: string,
  price: string,
  signal: AbortSignal,
  progress: (value: number) => void,
) {
  if (!/\.zip$/i.test(file.name) || file.size < 30 || file.size > VIDEO_LIMIT)
    throw Error("Choose a ZIP up to 2 GiB.");
  const { sha256 } = await import("@noble/hashes/sha2.js");
  const hash = sha256.create();
  const count = Math.ceil(file.size / VIDEO_PART);
  const read = async (i: number) =>
    new Uint8Array(
      await file.slice(i * VIDEO_PART, (i + 1) * VIDEO_PART).arrayBuffer(),
    );
  for (let i = 0; i < count; i++) {
    signal.throwIfAborted();
    const data = await read(i);
    if (!i && new DataView(data.buffer).getUint32(0) !== 0x504b0304)
      throw Error("Choose a valid template ZIP.");
    hash.update(data);
    progress(Math.floor((10 * (i + 1)) / count));
  }
  const { id, parts } = await changeVideo(
    {
      action: "start",
      title,
      price,
      bytes: file.size,
      sha256: hex(hash.digest()),
    },
    signal,
  );
  const completed = new Set(parts);
  let next = 0;
  async function send() {
    while (next < count) {
      const index = next++;
      if (completed.has(index)) continue;
      signal.throwIfAborted();
      const bytes = await read(index);
      const body = {
        action: "part",
        id,
        index,
        sha256: hex(sha256(bytes)),
        base64: base64(bytes),
      };
      for (let attempt = 0; ; attempt++) {
        try {
          await changeVideo(body, signal);
          break;
        } catch (error) {
          if (!retryable(error) || attempt >= 2 || signal.aborted) throw error;
          await new Promise((resolve) =>
            setTimeout(resolve, 750 * 2 ** attempt),
          );
        }
      }
      completed.add(index);
      progress(10 + Math.floor((89 * completed.size) / count));
    }
  }
  await Promise.all([send(), send()]);
  await changeVideo({ action: "finish", id }, signal);
  progress(100);
}
