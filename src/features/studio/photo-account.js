import { requestJSON } from "../../lib/browser/http.js";

export const photoChunkBytes = 512 * 1024;
export async function photoDigest(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
function encode(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return btoa(binary);
}
function identity(upload, file, sha256) {
  if (
    upload.bytes !== file.size ||
    upload.sha256 !== sha256 ||
    upload.mimeType !== file.type ||
    upload.chunkBytes !== photoChunkBytes ||
    new Set(upload.parts).size !== upload.parts.length ||
    upload.parts.some((part) => part >= Math.ceil(file.size / photoChunkBytes))
  )
    throw Error("The saved upload does not match this photo.");
}
export function createPhotoAccount(scope, transport = requestJSON) {
  const controller = new AbortController();
  scope.onDispose(() => controller.abort());
  const request = (path, method = "GET", body) =>
    transport(
      scope,
      "/api/photo-uploads/" + path,
      {
        method,
        signal: controller.signal,
        ...(body === undefined
          ? {}
          : {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }),
      },
      {
        timeoutMs: 30000,
        maxBytes: 800000,
        message:
          "Your private photo could not be saved. Select it again to resume.",
      },
    );
  return {
    close() {
      controller.abort();
    },
    list() {
      return request("");
    },
    async upload(file, progress = () => {}) {
      if (
        !file.size ||
        file.size > 5242880 ||
        !["image/png", "image/jpeg", "image/webp"].includes(file.type)
      )
        throw Error("Choose a PNG, JPG or WebP up to 5 MB.");
      controller.signal.throwIfAborted();
      const sha256 = await photoDigest(await file.arrayBuffer());
      controller.signal.throwIfAborted();
      let { upload } = await request("", "POST", {
        sha256,
        bytes: file.size,
        mimeType: file.type,
        name:
          (file.name || "Photo").replace(/[\x00-\x1f<>]/g, "").slice(0, 70) ||
          "Photo",
      });
      identity(upload, file, sha256);
      const acknowledged = new Set(upload.parts);
      let sent = [...acknowledged].reduce(
        (total, part) =>
          total + Math.min(photoChunkBytes, file.size - part * photoChunkBytes),
        0,
      );
      const emit = (complete = false) =>
        progress({
          id: upload.id,
          bytes: sent,
          total: file.size,
          percent: complete
            ? 100
            : Math.min(99, Math.floor((100 * sent) / file.size)),
          complete,
        });
      emit();
      if (upload.state !== "complete") {
        for (
          let part = 0;
          part < Math.ceil(file.size / photoChunkBytes);
          part++
        ) {
          controller.signal.throwIfAborted();
          if (acknowledged.has(part)) continue;
          const bytes = new Uint8Array(
            await file
              .slice(part * photoChunkBytes, (part + 1) * photoChunkBytes)
              .arrayBuffer(),
          );
          ({ upload } = await request(`${upload.id}/chunks/${part}/`, "PUT", {
            sha256: await photoDigest(bytes),
            base64: encode(bytes),
          }));
          identity(upload, file, sha256);
          if (!upload.parts.includes(part))
            throw Error("Photo chunk was not acknowledged.");
          sent += bytes.length;
          emit();
        }
        ({ upload } = await request(`${upload.id}/complete/`, "POST"));
      }
      identity(upload, file, sha256);
      if (upload.state !== "complete")
        throw Error("The photo has not finished saving.");
      sent = file.size;
      emit(true);
      return upload;
    },
    async download(upload) {
      if (
        upload.state !== "complete" ||
        upload.bytes < 1 ||
        upload.bytes > 5242880 ||
        upload.chunkBytes !== photoChunkBytes
      )
        throw Error("This photo is not ready.");
      const chunks = [];
      for (
        let part = 0;
        part < Math.ceil(upload.bytes / photoChunkBytes);
        part++
      ) {
        const result = await request(`${upload.id}/chunks/${part}/`);
        const bytes = Uint8Array.from(atob(result.base64), (character) =>
          character.charCodeAt(0),
        );
        if (
          bytes.length !==
            Math.min(photoChunkBytes, upload.bytes - part * photoChunkBytes) ||
          (await photoDigest(bytes)) !== result.sha256
        )
          throw Error("The photo download could not be verified.");
        chunks.push(bytes);
      }
      const file = new File(chunks, upload.name, { type: upload.mimeType });
      if ((await photoDigest(await file.arrayBuffer())) !== upload.sha256)
        throw Error("The saved photo checksum does not match.");
      return file;
    },
    remove(id) {
      return request(`${id}/`, "DELETE");
    },
    label(id, labels) {
      return request(`${id}/`, "PATCH", labels);
    },
  };
}
