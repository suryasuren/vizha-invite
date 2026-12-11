import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import { mkdir, readFile, writeFile, link, unlink } from "node:fs/promises";
import { resolve, join } from "node:path";
import { getStore } from "../storage/blobs.js";

// Immutable encrypted records: atomic insert prevents competing requests from
// creating duplicate orders. No process-memory or ephemeral serverless storage.
/**
 * @param {object} config
 * @param {string} [directory]
 * @param {{timeoutMs?: number, fetcher?: typeof fetch, storeFactory?: typeof getStore, signal?: AbortSignal}} [options]
 */
export function paymentStore(
  config,
  directory = resolve(/*turbopackIgnore: true*/ process.cwd(), ".payment-data"),
  { timeoutMs = 5000, fetcher = fetch, storeFactory = getStore, signal } = {},
) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 5000)
    throw new TypeError("Invalid payment storage deadline.");
  const namespace = createHash("sha256")
    .update(config.keyId)
    .digest("hex")
    .slice(0, 16);
  const hosted = config.storage !== "local";
  async function remoteOperation(action) {
    const controller = new AbortController();
    const cancellation = signal
      ? AbortSignal.any([controller.signal, signal])
      : controller.signal;
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const error = new Error("Payment storage deadline exceeded.");
        error.code = "ETIMEDOUT";
        controller.abort(error);
        reject(error);
      }, timeoutMs);
    });
    try {
      const remote = storeFactory({
        name: `payments-test-${namespace}`,
        consistency: "strong",
        fetch: async (url, options) => {
          // The SDK retries thrown network failures. A terminal 408 prevents
          // those retries from starting more network work after our deadline.
          if (cancellation.aborted) return new Response(null, { status: 408 });
          try {
            return await fetcher(url, {
              ...options,
              cache: "no-store",
              signal: cancellation,
            });
          } catch (error) {
            if (cancellation.aborted)
              return new Response(null, { status: 408 });
            throw error;
          }
        },
      });
      return await Promise.race([action(remote), deadline]);
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }
  const root = join(directory, namespace);
  const key = Buffer.from(config.dataKey, "hex");
  function seal(value) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const data = Buffer.concat([
      cipher.update(JSON.stringify(value), "utf8"),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
  }
  function unseal(value) {
    const data = Buffer.from(value, "base64");
    const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(12, 28));
    return JSON.parse(
      Buffer.concat([
        decipher.update(data.subarray(28)),
        decipher.final(),
      ]).toString("utf8"),
    );
  }
  function check(name) {
    if (!/^[a-zA-Z0-9_-]{1,160}$/.test(name))
      throw Error("Invalid payment storage key");
    return name;
  }
  return {
    async get(name) {
      check(name);
      if (hosted) {
        const value = await remoteOperation((remote) => remote.get(name));
        return value === null ? null : unseal(value);
      }
      try {
        return unseal(await readFile(join(root, name), "utf8"));
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
    },
    async insert(name, value) {
      check(name);
      const encrypted = seal(value);
      if (hosted)
        return (
          await remoteOperation((remote) =>
            remote.set(name, encrypted, { onlyIfNew: true }),
          )
        ).modified;
      await mkdir(root, { recursive: true, mode: 0o700 });
      const temporary = join(root, `tmp-${randomBytes(16).toString("hex")}`);
      await writeFile(temporary, encrypted, { flag: "wx", mode: 0o600 });
      try {
        await link(temporary, join(root, name));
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
