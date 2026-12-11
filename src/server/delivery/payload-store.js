import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, link, unlink } from "node:fs/promises";
import { join } from "node:path";
import { blobBackend, getStore } from "../storage/blobs.js";
import { attachmentBudget, mailbox } from "./config.js";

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
    if (
      !file ||
      typeof file.filename !== "string" ||
      !/^[a-zA-Z0-9_-]{1,160}\.png$/.test(file.filename) ||
      names.has(file.filename) ||
      file.content_type !== "image/png" ||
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
  const bytes = Buffer.from(JSON.stringify(value));
  if (bytes.length > payloadLimit)
    throw Error("Prepared delivery exceeds storage budget.");
  return bytes;
}

// Private worker storage. No URLs, credentials or ciphertext reach browser APIs.
// Local storage is explicit and used only by isolated tests, never as a fallback.
/**
 * @param {{environment: string, dataKey: string, keyId?: string, previousKeys?: Record<string, string>, storage?: string, siteID?: string, token?: string}} options
 * @param {string} [directory]
 */
export function deliveryPayloadStore(
  {
    environment,
    dataKey,
    keyId = "initial",
    previousKeys = {},
    storage = blobBackend(),
    siteID,
    token,
  },
  directory,
) {
  if (
    !["staging", "production"].includes(environment) ||
    typeof dataKey !== "string" ||
    !/^[0-9a-f]{64}$/i.test(dataKey) ||
    !["netlify", "postgres", "local"].includes(storage) ||
    ((siteID !== undefined || token !== undefined) &&
      (typeof siteID !== "string" ||
        !identifier.test(siteID) ||
        typeof token !== "string" ||
        !token ||
        /\s/.test(token))) ||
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
    (storage === "local" &&
      (environment !== "staging" || !directory || process.env.NETLIFY))
  )
    throw Error("Private delivery storage is not configured.");
  const namespace = `invitation-payloads-${environment}-v1`;
  const remote =
    storage !== "local"
      ? getStore({
          name: namespace,
          consistency: "strong",
          ...(siteID ? { siteID, token } : {}),
        })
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
