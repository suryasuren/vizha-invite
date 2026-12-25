import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";
import { BackendError, type BackendConfig } from "../environment";
import { TEMPLATE_CHUNK_BYTES } from "../../features/admin/contracts";

import { VIDEO_PART } from "../../features/admin/video-contracts";
export const digest = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");
export type TemplateStorage = {
  scope: string;
  put(id: string, part: number, bytes: Buffer): Promise<void>;
  read(id: string, part: number): Promise<Buffer>;
  putDerived(
    id: string,
    hash: string,
    bytes: Buffer,
    kind?: "video-part",
  ): Promise<void>;
  readDerived(
    id: string,
    hash: string,
    onProgress?: (prefix: Buffer) => void,
  ): Promise<Buffer>;
  remove(id: string): Promise<void>;
  close(): void;
};
export function templateStorage(
  config: BackendConfig,
  kind: "psd" | "video" = "psd",
): TemplateStorage {
  const video = kind === "video";
  const maxBytes = video ? VIDEO_PART : TEMPLATE_CHUNK_BYTES;
  function key(id: string, part?: number) {
    if (
      !/^[a-f0-9-]{36}$/.test(id) ||
      (part !== undefined &&
        (!Number.isInteger(part) || part < 0 || part > (video ? 682 : 599)))
    )
      throw Error("Invalid template object key");
    return `${video ? "admin-videos" : "admin-templates"}/${id}/${part === undefined ? "" : part}`;
  }
  function derivedKey(id: string, hash: string) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw Error("Invalid derived asset hash");
    return key(id) + "derived/" + hash;
  }

  const prefix = config.environment.toUpperCase();
  const env = (name: string) =>
    process.env[`${prefix}_ADMIN_STORAGE_${name}`]?.trim() || "";
  const bucket = env("BUCKET");
  if (!bucket) {
    if (!config.local || config.environment !== "staging")
      throw new BackendError(
        "Private template storage is not configured.",
        503,
        "UNAVAILABLE",
      );
    const root = video
      ? path.resolve(
          process.env.HOME || process.cwd(),
          ".vizha/private-video-staging",
        )
      : path.resolve(process.cwd(), ".local/private-template-files");
    return {
      scope: `local:${root}`,
      async put(id, part, bytes) {
        const target = path.join(root, key(id, part));
        await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
        try {
          await writeFile(target, bytes, { flag: "wx", mode: 0o600 });
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
          if (digest(await readFile(target)) !== digest(bytes))
            throw new BackendError(
              "This file part conflicts with the original upload.",
              409,
              "CONFLICT",
            );
        }
      },
      async putDerived(id, hash, bytes) {
        if (bytes.length > 10 * 1024 * 1024 || digest(bytes) !== hash)
          throw Error("Invalid derived asset");
        const target = path.join(root, derivedKey(id, hash));
        await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
        await writeFile(target, bytes, { mode: 0o600 });
      },
      readDerived: (id, hash) =>
        readFile(path.join(root, derivedKey(id, hash))),
      read: (id, part) => readFile(path.join(root, key(id, part))),
      remove: (id) =>
        rm(path.join(root, key(id)), { recursive: true, force: true }),
      close() {},
    };
  }
  const endpoint = env("ENDPOINT"),
    accessKeyId = env("ACCESS_KEY_ID"),
    secretAccessKey = env("SECRET_ACCESS_KEY");
  if (!endpoint.startsWith("https://") || !accessKeyId || !secretAccessKey)
    throw new BackendError("Private template storage is not configured.");
  const url = new URL(endpoint);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) ||
    (config.environment === "production" &&
      endpoint === process.env.STAGING_ADMIN_STORAGE_ENDPOINT &&
      bucket === process.env.STAGING_ADMIN_STORAGE_BUCKET)
  )
    throw new BackendError("Invalid private storage configuration.");
  const client = new S3Client({
    endpoint,
    region: env("REGION") || "auto",
    credentials: { accessKeyId, secretAccessKey },
    maxAttempts: 1,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  // Bound each immutable part request, independently of the total upload size.
  const signal = () => AbortSignal.timeout(60000);
  const store: TemplateStorage = {
    scope: `s3:${endpoint}/${bucket}`,
    async put(id, part, bytes) {
      try {
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key(id, part),
            Body: bytes,
            ContentLength: bytes.length,
            ContentType: "application/octet-stream",
            CacheControl: "private, no-store",
            IfNoneMatch: "*",
            ContentMD5: createHash("md5").update(bytes).digest("base64"),
          }),
          { abortSignal: signal() },
        );
      } catch (error) {
        if (
          (error as { $metadata?: { httpStatusCode?: number } }).$metadata
            ?.httpStatusCode !== 412
        )
          throw error;
        if (digest(await store.read(id, part)) !== digest(bytes))
          throw new BackendError(
            "This file part conflicts with the original upload.",
            409,
            "CONFLICT",
          );
      }
    },
    async read(id, part) {
      const deadline = signal();
      const result = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: key(id, part) }),
        { abortSignal: deadline },
      );
      const stream = result.Body as import("node:stream").Readable | undefined;
      if (!stream) throw Error("Missing template file part");
      const cancel = () => stream.destroy(Error("Template read deadline"));
      deadline.addEventListener("abort", cancel, { once: true });
      try {
        deadline.throwIfAborted();
        if (!result.ContentLength || result.ContentLength > maxBytes)
          throw Error("Invalid template part length");
        const chunks: Buffer[] = [];
        let length = 0;
        for await (const chunk of stream) {
          length += chunk.length;
          if (length > maxBytes) throw Error("Template part too large");
          chunks.push(Buffer.from(chunk));
        }
        if (length !== result.ContentLength)
          throw Error("Incomplete template part");
        return Buffer.concat(chunks);
      } finally {
        deadline.removeEventListener("abort", cancel);
        stream.destroy();
      }
    },
    async putDerived(id, hash, bytes, kind) {
      if (bytes.length > 10 * 1024 * 1024 || digest(bytes) !== hash)
        throw Error("Invalid derived asset");
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: derivedKey(id, hash),
          Body: bytes,
          ContentType:
            kind === "video-part"
              ? "application/octet-stream"
              : video && bytes.toString("ascii", 8, 12) !== "WEBP"
                ? "application/json"
                : "image/webp",
          ContentLength: bytes.length,
          CacheControl: "private, no-store",
        }),
        { abortSignal: signal() },
      );
    },
    async readDerived(id, hash, onProgress) {
      const deadline = signal();
      const result = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: derivedKey(id, hash) }),
        { abortSignal: deadline },
      );
      const stream = result.Body as import("node:stream").Readable | undefined;
      if (!stream) throw Error("Missing generated artwork");
      const cancel = () => stream.destroy(Error("Artwork read deadline"));
      deadline.addEventListener("abort", cancel, { once: true });
      try {
        if (!result.ContentLength || result.ContentLength > 10 * 1024 * 1024)
          throw Error("Invalid artwork size");
        const bytes = Buffer.alloc(result.ContentLength);
        let size = 0;
        for await (const chunk of stream) {
          if (size + chunk.length > bytes.length)
            throw Error("Artwork size mismatch");
          bytes.set(chunk, size);
          size += chunk.length;
          onProgress?.(bytes.subarray(0, size));
        }
        if (size !== bytes.length || digest(bytes) !== hash)
          throw Error("Artwork integrity mismatch");
        return bytes;
      } finally {
        deadline.removeEventListener("abort", cancel);
        stream.destroy();
      }
    },
    async remove(id) {
      const list = await client.send(
        new ListObjectsV2Command({
          Bucket: bucket,
          Prefix: key(id),
          MaxKeys: 1000,
        }),
        { abortSignal: signal() },
      );
      if (list.IsTruncated) throw Error("Unexpected template part count");
      if (list.Contents?.length) {
        const result = await client.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: { Objects: list.Contents.map(({ Key }) => ({ Key })) },
          }),
          { abortSignal: signal() },
        );
        if (result.Errors?.length) throw Error("Template cleanup incomplete");
      }
    },
    close() {
      client.destroy();
    },
  };
  return store;
}
