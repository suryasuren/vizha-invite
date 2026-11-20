import { createHash } from "node:crypto";
import { accountId } from "./migrate.mjs";

export async function createMultipartStorage(credentials) {
  const sdk = await import("@aws-sdk/client-s3");
  const client = new sdk.S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials,
    maxAttempts: 2,
  });
  const send = (command, signal) =>
    client.send(command, {
      abortSignal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(120000)])
        : AbortSignal.timeout(120000),
    });
  const target = ({ bucket, key }) => ({ Bucket: bucket, Key: key });
  return {
    async verify(identity, signal) {
      const deadline = signal
        ? AbortSignal.any([signal, AbortSignal.timeout(120000)])
        : AbortSignal.timeout(120000);
      let response;
      try {
        response = await send(
          new sdk.GetObjectCommand(target(identity)),
          deadline,
        );
      } catch (error) {
        if (error.name === "NoSuchKey") return false;
        throw error;
      }
      const hash = createHash("sha256");
      let bytes = 0;
      const cancel = () =>
        response.Body.destroy(new Error("Remote read cancelled"));
      deadline.addEventListener("abort", cancel, { once: true });
      try {
        deadline.throwIfAborted();
        if (response.ContentLength !== identity.bytes)
          throw Error("Existing object size mismatch");
        for await (const chunk of response.Body) {
          deadline.throwIfAborted();
          bytes += chunk.length;
          if (bytes > identity.bytes)
            throw Error("Existing object exceeds expected size");
          hash.update(chunk);
        }
        if (bytes !== identity.bytes || hash.digest("hex") !== identity.sha256)
          throw Error("Existing object checksum mismatch");
        return true;
      } finally {
        deadline.removeEventListener("abort", cancel);
        response.Body.destroy();
      }
    },
    async create(identity, signal) {
      const response = await send(
        new sdk.CreateMultipartUploadCommand({
          ...target(identity),
          ContentType: identity.mimeType || "application/octet-stream",
          CacheControl: "private, no-store",
          Metadata: { sha256: identity.sha256 },
        }),
        signal,
      );
      if (!response.UploadId) throw Error("Missing upload identity");
      return response.UploadId;
    },
    async list(identity, UploadId, signal) {
      const parts = [];
      let marker;
      do {
        const response = await send(
          new sdk.ListPartsCommand({
            ...target(identity),
            UploadId,
            PartNumberMarker: marker,
            MaxParts: 1000,
          }),
          signal,
        );
        parts.push(...(response.Parts || []));
        if (parts.length > 256) throw Error("Unexpected part count");
        if (!response.IsTruncated) break;
        if (
          !response.NextPartNumberMarker ||
          response.NextPartNumberMarker === marker
        )
          throw Error("Invalid part pagination");
        marker = response.NextPartNumberMarker;
      } while (true);
      return parts;
    },
    async part(identity, UploadId, PartNumber, Body, signal) {
      const response = await send(
        new sdk.UploadPartCommand({
          ...target(identity),
          UploadId,
          PartNumber,
          Body,
          ContentLength: Body.length,
          ContentMD5: createHash("md5").update(Body).digest("base64"),
        }),
        signal,
      );
      return response.ETag;
    },
    async complete(identity, UploadId, Parts, signal) {
      await send(
        new sdk.CompleteMultipartUploadCommand({
          ...target(identity),
          UploadId,
          MultipartUpload: { Parts },
          IfNoneMatch: "*",
        }),
        signal,
      );
    },
    async abort(identity, UploadId) {
      await send(
        new sdk.AbortMultipartUploadCommand({ ...target(identity), UploadId }),
      );
    },
    close() {
      client.destroy();
    },
  };
}
