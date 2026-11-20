import { createHash } from "node:crypto";
import { open } from "node:fs/promises";
import { constants } from "node:fs";

export const partBytes = 8 * 1024 * 1024;
export const maximumUploadBytes = 2 * 1024 * 1024 * 1024;
const md5 = (bytes) => createHash("md5").update(bytes).digest("hex");

/** Sequential R2 parts bound memory and can reconcile an acknowledgement lost before checkpointing. */
export async function uploadMultipart({
  filename,
  identity,
  storage,
  journal,
  progress = () => {},
  signal,
}) {
  if (
    !identity ||
    identity.bucket !== "vizha-sources-staging" ||
    !/^sources\/[a-f0-9]{64}\/[^/]+$/.test(identity.key) ||
    !/^[a-f0-9]{64}$/.test(identity.sha256) ||
    !identity.key.startsWith(`sources/${identity.sha256}/`) ||
    !Number.isSafeInteger(identity.bytes) ||
    identity.bytes < 1 ||
    identity.bytes > maximumUploadBytes
  )
    throw Error("Invalid private upload identity");
  signal?.throwIfAborted();
  const file = await open(filename, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size !== identity.bytes)
      throw Error("Upload source changed");
    const saved = await journal.read();
    if (
      saved &&
      (saved.version !== 1 ||
        saved.partBytes !== partBytes ||
        ["bucket", "key", "sha256", "bytes"].some(
          (key) => saved.identity?.[key] !== identity[key],
        ) ||
        typeof saved.uploadId !== "string" ||
        !saved.uploadId ||
        saved.uploadId.length > 2048)
    )
      throw Error("Upload checkpoint does not match this source");
    if (await storage.verify(identity, signal)) {
      await journal.remove();
      progress({
        phase: "verified",
        bytes: identity.bytes,
        total: identity.bytes,
        percent: 100,
      });
      return {
        verified: true,
        resumedParts: 0,
        uploadedParts: 0,
        alreadyPresent: true,
      };
    }
    let state = saved;
    let remote = [];
    if (state) {
      try {
        remote = await storage.list(identity, state.uploadId, signal);
      } catch (error) {
        if (error.name !== "NoSuchUpload") throw error;
        // A lost completion acknowledgement may have committed the immutable object.
        if (await storage.verify(identity, signal)) {
          await journal.remove();
          progress({
            phase: "verified",
            bytes: identity.bytes,
            total: identity.bytes,
            percent: 100,
          });
          return {
            verified: true,
            resumedParts: 0,
            uploadedParts: 0,
            alreadyPresent: true,
          };
        }
        state = null;
      }
    }
    if (!state) {
      const uploadId = await storage.create(identity, signal);
      state = { version: 1, identity, uploadId, partBytes };
      try {
        await journal.write(state);
      } catch (error) {
        await storage.abort(identity, uploadId).catch(() => {});
        throw error;
      }
    }
    const remoteParts = new Map();
    const count = Math.ceil(identity.bytes / partBytes);
    for (const part of remote) {
      if (
        !Number.isSafeInteger(part.PartNumber) ||
        part.PartNumber < 1 ||
        part.PartNumber > count ||
        remoteParts.has(part.PartNumber)
      )
        throw Error("Unexpected remote upload parts");
      remoteParts.set(part.PartNumber, part);
    }
    let resumedParts = 0,
      uploadedParts = 0,
      position = 0;
    const hash = createHash("sha256");
    const complete = [];
    progress({
      phase: "uploading",
      bytes: 0,
      total: identity.bytes,
      percent: 0,
    });
    for (let number = 1; number <= count; number++) {
      signal?.throwIfAborted();
      const length = Math.min(partBytes, identity.bytes - position);
      const bytes = Buffer.allocUnsafe(length);
      let read = 0;
      while (read < length) {
        const result = await file.read(
          bytes,
          read,
          length - read,
          position + read,
        );
        if (!result.bytesRead) throw Error("Upload source changed");
        read += result.bytesRead;
      }
      hash.update(bytes);
      const expectedETag = `"${md5(bytes)}"`;
      const remotePart = remoteParts.get(number);
      let etag;
      if (
        remotePart &&
        remotePart.ETag === expectedETag &&
        remotePart.Size === length
      ) {
        resumedParts++;
        etag = remotePart.ETag;
      } else {
        etag = await storage.part(
          identity,
          state.uploadId,
          number,
          bytes,
          signal,
        );
        if (etag !== expectedETag) throw Error("Upload part checksum mismatch");
        uploadedParts++;
      }
      complete.push({ PartNumber: number, ETag: etag });
      position += length;
      // 100% is reserved for the committed object's full SHA-256 readback.
      progress({
        phase: "uploading",
        bytes: position,
        total: identity.bytes,
        percent: Math.min(99, Math.floor((100 * position) / identity.bytes)),
        resumedParts,
        uploadedParts,
      });
    }
    if (
      hash.digest("hex") !== identity.sha256 ||
      (await file.stat()).size !== identity.bytes
    )
      throw Error("Upload source changed; completion refused");
    signal?.throwIfAborted();
    progress({
      phase: "verifying",
      bytes: position,
      total: identity.bytes,
      percent: 99,
    });
    let verified = false;
    try {
      await storage.complete(identity, state.uploadId, complete, signal);
    } catch (error) {
      // Never assume a timeout means completion failed or overwrite a competing object.
      verified = await storage.verify(identity, signal);
      if (!verified) throw error;
    }
    if (!verified && !(await storage.verify(identity, signal)))
      throw Error("Completed upload was not found");
    await journal.remove();
    progress({
      phase: "verified",
      bytes: position,
      total: identity.bytes,
      percent: 100,
      resumedParts,
      uploadedParts,
    });
    return {
      verified: true,
      resumedParts,
      uploadedParts,
      alreadyPresent: false,
    };
  } finally {
    await file.close();
  }
}
