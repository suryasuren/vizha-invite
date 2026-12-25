import { VIDEO_PART } from "../../features/admin/video-contracts";
import { digest, type TemplateStorage } from "./storage";

// Authenticate the opening frames incrementally, without extra R2 requests.
const blockSize = 128 * 1024;
export function startupHashes(firstPart: Buffer) {
  const hashes = [];
  for (let i = 0; i + blockSize < firstPart.length; i += blockSize)
    hashes.push(digest(firstPart.subarray(i, i + blockSize)));
  return hashes;
}

export async function coverResponse(
  store: TemplateStorage,
  proof: string,
  hash: string,
) {
  const data = await store.readDerived(proof, hash);
  if (digest(data) !== hash) throw Error("Invalid cover");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}

export async function proofResponse(
  request: Request,
  store: TemplateStorage,
  draft: { proof_id: string; proof_bytes: number; proof_sha256: string[] },
  sample?: { size: number; hashes: string[]; startup?: string[] },
) {
  const size = sample?.size ?? draft.proof_bytes;
  const hashes = sample?.hashes ?? draft.proof_sha256;
  const range = request.headers.get("range");
  const match = range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = Number(match?.[1] || 0),
    end = Math.min(Number(match?.[2] || size - 1), size - 1);
  if ((range && !match) || start > end || !Number.isSafeInteger(start))
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  let offset = start;
  const stream = new ReadableStream({
    async pull(controller) {
      try {
        const index = Math.floor(offset / VIDEO_PART);
        let block = 0;
        function sendOpening(prefix: Buffer) {
          while (
            sample?.startup &&
            block < sample.startup.length &&
            (block + 1) * blockSize <= prefix.length &&
            offset <= end
          ) {
            const from = block * blockSize;
            const to = from + blockSize;
            if (digest(prefix.subarray(from, to)) !== sample.startup[block])
              throw Error("Sample block checksum mismatch");
            block++;
            if (to <= offset) continue;
            const next = Math.min(to, end + 1);
            controller.enqueue(prefix.subarray(offset, next));
            offset = next;
          }
        }
        const data = sample
          ? await store.readDerived(
              draft.proof_id,
              hashes[index],
              index === 0 && sample.startup ? sendOpening : undefined,
            )
          : await store.read(draft.proof_id, index);
        if (digest(data) !== hashes[index])
          throw Error("Proof checksum mismatch");
        if (offset <= end) {
          const bytes = data.subarray(
            offset - index * VIDEO_PART,
            Math.min(data.length, end - index * VIDEO_PART + 1),
          );
          if (!bytes.length) throw Error("Missing video part");
          controller.enqueue(bytes);
          offset += bytes.length;
        }
        if (offset > end) {
          controller.close();
          store.close();
        }
      } catch (error) {
        store.close();
        controller.error(error);
      }
    },
    cancel() {
      store.close();
    },
  });
  return new Response(stream, {
    status: range ? 206 : 200,
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": "video/mp4",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      ...(range
        ? { "Content-Range": "bytes " + start + "-" + end + "/" + size }
        : {}),
    },
  });
}
