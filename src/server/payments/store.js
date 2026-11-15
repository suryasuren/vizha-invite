import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import { mkdir, readFile, writeFile, link, unlink } from "node:fs/promises";
import { resolve, join } from "node:path";
import { getStore } from "@netlify/blobs";

// Immutable encrypted records: atomic insert prevents competing requests from
// creating duplicate orders. No process-memory or ephemeral serverless storage.
export function paymentStore(
  config,
  directory = resolve(/*turbopackIgnore: true*/ process.cwd(), ".payment-data"),
) {
  const namespace = createHash("sha256")
    .update(config.keyId)
    .digest("hex")
    .slice(0, 16);
  const remote =
    config.storage === "netlify"
      ? getStore({ name: `payments-test-${namespace}`, consistency: "strong" })
      : null;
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
      if (remote) {
        const value = await remote.get(name);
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
      if (remote)
        return (await remote.set(name, encrypted, { onlyIfNew: true }))
          .modified;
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
