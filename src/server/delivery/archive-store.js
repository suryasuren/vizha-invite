import {
  S3Client,
  HeadObjectCommand,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  archiveLimit,
  archiveRetentionDays,
  downloadLifetimeSeconds,
  deliveryItemId,
  deliveryStorageEndpoint,
} from "./archive-config.js";

const digest = /^[a-f0-9]{64}$/;
export class DeliveryArchiveUnavailableError extends Error {
  constructor() {
    super("The private invitation archive is unavailable.");
    this.name = "DeliveryArchiveUnavailableError";
  }
}
const keyFor = (id) => {
  if (!deliveryItemId(id)) throw Error("Invalid delivery identity.");
  return `invitations/${id}.zip`;
};
const notFound = (error) => error?.$metadata?.httpStatusCode === 404;

export function privateDeliveryStore(
  config,
  {
    client = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      forcePathStyle: true,
      credentials: config.credentials,
      maxAttempts: 1,
      requestChecksumCalculation: "WHEN_REQUIRED",
    }),
    sign = getSignedUrl,
    now = () => Date.now(),
  } = {},
) {
  if (
    config.endpoint !== deliveryStorageEndpoint ||
    !/^vizha-private-deliveries-(staging|production)$/.test(config.bucket)
  )
    throw Error("Invalid private delivery storage target.");
  const deadline = (signal, timeoutMs = 60000) =>
    AbortSignal.any([
      AbortSignal.timeout(timeoutMs),
      ...(signal ? [signal] : []),
    ]);
  const head = async (id, signal) => {
    try {
      return await client.send(
        new HeadObjectCommand({
          Bucket: config.bucket,
          Key: keyFor(id),
        }),
        { abortSignal: signal },
      );
    } catch (error) {
      if (notFound(error)) return null;
      throw error;
    }
  };
  function validate(object, id) {
    if (!object) throw new DeliveryArchiveUnavailableError();
    const m = object?.Metadata;
    if (
      !object ||
      !m ||
      m["item-id"] !== id ||
      m.format !== "png-zip-v1" ||
      !digest.test(m.sha256 || "") ||
      !digest.test(m["source-sha256"] || "") ||
      !Number.isSafeInteger(object.ContentLength) ||
      object.ContentLength < 1 ||
      object.ContentLength > archiveLimit ||
      object.ContentType !== "application/zip" ||
      object.CacheControl !== "private, no-store" ||
      !/^(?:[1-9]|1[0-2])$/.test(m.pages || "") ||
      !Number.isFinite(Date.parse(m["expires-at"]))
    )
      throw Error("The private invitation archive is unavailable.");
    if (Date.parse(m["expires-at"]) <= now())
      throw new DeliveryArchiveUnavailableError();
    return object;
  }
  return {
    async publish(id, archive, sourceSHA256, signal) {
      const key = keyFor(id);
      if (
        !digest.test(sourceSHA256) ||
        !digest.test(archive.sha256) ||
        !/^[A-Za-z0-9+/]{22}==$/.test(archive.contentMD5 || "") ||
        !Number.isSafeInteger(archive.bytes) ||
        archive.bytes < 1 ||
        archive.bytes > archiveLimit ||
        !Number.isSafeInteger(archive.pages) ||
        archive.pages < 1 ||
        archive.pages > 12
      )
        throw Error("Invalid private invitation archive.");
      const operation = deadline(signal);
      operation.throwIfAborted();
      let object = await head(id, operation);
      let created = false;
      if (!object) {
        const body = archive.open();
        try {
          await client.send(
            new PutObjectCommand({
              Bucket: config.bucket,
              Key: key,
              Body: body,
              ContentLength: archive.bytes,
              ContentMD5: archive.contentMD5,
              ContentType: "application/zip",
              CacheControl: "private, no-store",
              ContentDisposition: `attachment; filename="invitation-${id}.zip"`,
              IfNoneMatch: "*",
              Metadata: {
                format: "png-zip-v1",
                "item-id": id,
                sha256: archive.sha256,
                "source-sha256": sourceSHA256,
                pages: String(archive.pages),
                "expires-at": new Date(
                  now() + archiveRetentionDays * 86400000,
                ).toISOString(),
              },
            }),
            { abortSignal: operation },
          );
          created = true;
        } catch (error) {
          // Only an atomic-create conflict is safe to resolve immediately.
          // An ambiguous transport failure is retried by the durable job later.
          if (error?.$metadata?.httpStatusCode !== 412) throw error;
        } finally {
          body.destroy();
        }
        object = await head(id, operation);
      }
      validate(object, id);
      if (
        created &&
        (object.ContentLength !== archive.bytes ||
          object.Metadata.sha256 !== archive.sha256)
      )
        throw Error("The uploaded invitation archive could not be verified.");
      if (
        object.Metadata["source-sha256"] !== sourceSHA256 ||
        Number(object.Metadata.pages) !== archive.pages
      )
        throw Error("An existing invitation archive contains different pages.");
      // A previously verified package remains immutable across ZIP library upgrades.
      return {
        expiresAt: object.Metadata["expires-at"],
        bytes: object.ContentLength,
      };
    },
    async download(id, signal) {
      const operation = deadline(signal, 10000);
      operation.throwIfAborted();
      const object = validate(await head(id, operation), id);
      const expiresIn = Math.min(
        downloadLifetimeSeconds,
        Math.floor((Date.parse(object.Metadata["expires-at"]) - now()) / 1000),
      );
      if (expiresIn < 1) throw new DeliveryArchiveUnavailableError();
      const url = await sign(
        client,
        new GetObjectCommand({
          Bucket: config.bucket,
          Key: keyFor(id),
          ResponseContentType: "application/zip",
          ResponseCacheControl: "private, no-store",
          ResponseContentDisposition: `attachment; filename="invitation-${id}.zip"`,
        }),
        { expiresIn },
      );
      operation.throwIfAborted();
      const checked = new URL(url);
      if (
        checked.origin !== config.endpoint ||
        checked.username ||
        checked.password ||
        checked.pathname !== `/${config.bucket}/${keyFor(id)}`
      )
        throw Error("Invalid private download destination.");
      return url;
    },
    close() {
      client.destroy();
    },
  };
}
