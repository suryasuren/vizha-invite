import { createHash } from "node:crypto";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { BackendError } from "../environment";
import { photoCredentialStatus } from "./credentials.js";

const bucket = "vizha-customer-uploads-staging";
const endpoint =
  "https://53adb7a91d7eea63eade9d192c0d908c.r2.cloudflarestorage.com";
export const sha256 = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
export const isPhotoId = (id: string) =>
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
export function photoStorage() {
  const accessKeyId = process.env.PHOTO_R2_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.PHOTO_R2_SECRET_ACCESS_KEY || "";
  const credential = photoCredentialStatus();
  if (
    process.env.APP_ENV !== "staging" ||
    !credential.valid ||
    credential.expired
  )
    throw new BackendError(
      "Private photo saving is temporarily unavailable.",
      503,
      "UNAVAILABLE",
    );
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
    // R2 rejects an SDK-added CRC checksum alongside our explicit Content-MD5.
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const operationDeadline = AbortSignal.timeout(25000);
  const signal = () =>
    AbortSignal.any([operationDeadline, AbortSignal.timeout(10000)]);
  const send = (command: PutObjectCommand) =>
    client.send(command, { abortSignal: signal() });
  return {
    async read(key: string, maximum: number) {
      const deadline = signal();
      const response = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { abortSignal: deadline },
      );
      const body = response.Body;
      if (!body || typeof body.transformToByteArray !== "function")
        throw Error("Missing photo object body");
      const chunks: Buffer[] = [];
      let length = 0;
      // SDK response streams must remain bounded after headers arrive.
      const stream = body as import("node:stream").Readable;
      const cancel = () => stream.destroy(new Error("Photo read deadline"));
      deadline.addEventListener("abort", cancel, { once: true });
      try {
        deadline.throwIfAborted();
        if (
          response.ContentLength === undefined ||
          response.ContentLength > maximum
        )
          throw Error("Unexpected photo object size");
        for await (const chunk of stream) {
          length += chunk.length;
          if (length > maximum) throw Error("Photo object exceeds its limit");
          chunks.push(Buffer.from(chunk));
        }
        if (length !== response.ContentLength)
          throw Error("Incomplete photo object");
        return Buffer.concat(chunks);
      } finally {
        deadline.removeEventListener("abort", cancel);
        stream.destroy();
      }
    },
    async put(key: string, bytes: Buffer) {
      try {
        await send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: bytes,
            ContentLength: bytes.length,
            ContentType: "application/octet-stream",
            CacheControl: "private, no-store",
            ContentMD5: createHash("md5").update(bytes).digest("base64"),
            IfNoneMatch: "*",
          }),
        );
      } catch (error) {
        if (
          (error as { $metadata?: { httpStatusCode?: number } }).$metadata
            ?.httpStatusCode !== 412
        )
          throw error;
        const existing = await this.read(key, bytes.length);
        if (
          existing.length !== bytes.length ||
          sha256(existing) !== sha256(bytes)
        )
          throw new BackendError(
            "This upload chunk conflicts with the saved file. Start the photo again.",
            409,
            "CONFLICT",
          );
      }
    },
    async remove(id: string) {
      if (!isPhotoId(id)) throw Error("Invalid photo identity");
      const list = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: `photos/${id}/`,
          MaxKeys: 20,
        }),
        { abortSignal: signal() },
      );
      if (list.IsTruncated) throw Error("Unexpected photo object count");
      const objects = (list.Contents || []).map(({ Key }) => ({ Key }));
      if (objects.length) {
        const result = await client.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: { Objects: objects, Quiet: true },
          }),
          { abortSignal: signal() },
        );
        if (result.Errors?.length) throw Error("Photo cleanup incomplete");
      }
    },
    close() {
      client.destroy();
    },
  };
}
