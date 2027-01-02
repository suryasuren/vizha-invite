import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, link, unlink } from "node:fs/promises";
import { join } from "node:path";
import { postgresStore } from "../storage/blobs.js";
import { attachmentBudget, mailbox } from "./config.js";

// Existing encrypted jobs may still contain PNGs. Preserve their retry bytes.
const attachmentTypes = {
  png: "image/png",
  jpg: "image/jpeg",
  pdf: "application/pdf",
  mp4: "video/mp4",
};
const payloadLimit = attachmentBudget + 2 * 1024 * 1024;
const identifier =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateDeliveryPayload(value) {
  const message = value?.message;
  if (
    !identifier.test(value?.itemId || "") ||
    !message ||
    !mailbox(message.to) ||
    typeof message.subject !== "string" ||
    !message.subject.trim() ||
    message.subject.length > 998 ||
    /[\r\n]/.test(message.subject) ||
    typeof message.html !== "string" ||
    typeof message.text !== "string" ||
    message.html.length > 1024 * 1024 ||
    message.text.length > 1024 * 1024 ||
    !Array.isArray(message.attachments) ||
    message.attachments.length > 100
  )
    throw Error("Invalid prepared delivery payload.");
  let attachmentBytes = 0;
  const names = new Set();
  for (const file of message.attachments) {
    const ext =
      typeof file?.filename === "string" &&
      /^[a-zA-Z0-9_-]{1,160}\.(png|jpg|pdf|mp4)$/.exec(file.filename)?.[1];
    if (
      !ext ||
      names.has(file.filename) ||
      file.content_type !== attachmentTypes[ext] ||
      typeof file.content !== "string" ||
      !file.content ||
      file.content.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(file.content)
    )
      throw Error("Invalid prepared delivery attachment.");
    names.add(file.filename);
    attachmentBytes += file.content.length;
    if (attachmentBytes > attachmentBudget)
      throw Error("Prepared delivery exceeds attachment budget.");
  }
  const files = message.attachments;
  if (
    files.some(
      (file) =>
        file.content_type === "image/jpeg" ||
        file.content_type === "application/pdf",
    )
  ) {
    if (
      files.length < 2 ||
      files.length > 13 ||
      files.at(-1).content_type !== "application/pdf" ||
      files.slice(0, -1).some((file) => file.content_type !== "image/jpeg")
    )
      throw Error("Incomplete e-invitation attachment set.");
  }
  if (
    files.length > 1 &&
    files.some((file) => file.content_type === "video/mp4")
  )
    throw Error("A video delivery requires a single MP4.");
  const bytes = Buffer.from(JSON.stringify(value));
  if (bytes.length > payloadLimit)
    throw Error("Prepared delivery exceeds storage budget.");
  return bytes;
}

/**
 * @param {{environment: string, dataKey: string, keyId?: string, previousKeys?: Record<string, string>, storage?: string, pool?: import("pg").Pool}} options
 * @param {string} [directory]
 */
export function deliveryPayloadStore(
  {
    environment,
    dataKey,
    keyId = "initial",
    previousKeys = {},
    storage = "postgres",
    pool,
  },
  directory,
) {
  if (
    !["staging", "production"].includes(environment) ||
    typeof dataKey !== "string" ||
    !/^[0-9a-f]{64}$/i.test(dataKey) ||
    !["postgres", "local"].includes(storage) ||
    !/^[a-zA-Z0-9_-]{1,32}$/.test(keyId) ||
    !previousKeys ||
    typeof previousKeys !== "object" ||
    Array.isArray(previousKeys) ||
    Object.keys(previousKeys).length > 3 ||
    Object.entries(previousKeys).some(
      ([id, secret]) =>
        id === keyId ||
        !/^[a-zA-Z0-9_-]{1,32}$/.test(id) ||
        typeof secret !== "string" ||
        !/^[0-9a-f]{64}$/i.test(secret),
    ) ||
    (storage === "local" && (environment !== "staging" || !directory))
  )
    throw Error("Private delivery storage is not configured.");
  const namespace = `invitation-payloads-${environment}-v1`;
  const remote =
    storage !== "local"
      ? postgresStore(namespace, pool ? async () => pool : undefined)
      : null;
  const key = Buffer.from(dataKey, "hex");
  const keys = new Map(
    Object.entries({ ...previousKeys, [keyId]: dataKey }).map(
      ([id, secret]) => [id, Buffer.from(secret, "hex")],
    ),
  );
  const check = (id) => {
    if (!identifier.test(id))
      throw Error("Invalid delivery storage identifier.");
  };
  const context = (id, version) => Buffer.from(`${namespace}/${id}/${version}`);
  return {
    async get(id) {
      check(id);
      let encoded;
      if (remote) encoded = await remote.get(id);
      else {
        try {
          encoded = await readFile(join(directory, id), "utf8");
        } catch (error) {
          if (error.code === "ENOENT") return null;
          throw error;
        }
      }
      if (encoded === null) return null;
      try {
        if (encoded.length > Math.ceil((payloadLimit + 28) / 3) * 4 + 40)
          throw Error();
        const [format, version, ciphertext, extra] = encoded.split(".");
        const decryptKey = keys.get(version);
        if (
          format !== "v1" ||
          !decryptKey ||
          !ciphertext ||
          extra !== undefined
        )
          throw Error();
        const sealed = Buffer.from(ciphertext, "base64");
        if (sealed.length < 29) throw Error();
        const decipher = createDecipheriv(
          "aes-256-gcm",
          decryptKey,
          sealed.subarray(0, 12),
        );
        decipher.setAAD(context(id, version));
        decipher.setAuthTag(sealed.subarray(12, 28));
        const value = JSON.parse(
          Buffer.concat([
            decipher.update(sealed.subarray(28)),
            decipher.final(),
          ]).toString("utf8"),
        );
        validateDeliveryPayload(value);
        return value;
      } catch {
        throw Error("Stored delivery payload could not be verified.");
      }
    },
    async insert(id, value) {
      check(id);
      const bytes = validateDeliveryPayload(value);
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(context(id, keyId));
      const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
      const sealed =
        `v1.${keyId}.` +
        Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
      if (remote)
        return (await remote.set(id, sealed, { onlyIfNew: true })).modified;
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const temporary = join(
        directory,
        `tmp-${randomBytes(16).toString("hex")}`,
      );
      await writeFile(temporary, sealed, { flag: "wx", mode: 0o600 });
      try {
        await link(temporary, join(directory, id));
        return true;
      } catch (error) {
        if (error.code === "EEXIST") return false;
        throw error;
      } finally {
        await unlink(temporary);
      }
    },
  };
}
