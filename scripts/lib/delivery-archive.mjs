import {
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { chmod, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import yazl from "yazl";
import { archiveLimit } from "../../src/server/delivery/archive-config.js";

export const maximumArchiveBytes = archiveLimit;

/** Keep the archive private until a caller has published and verified it. */
export async function withDeliveryArchive(
  pages,
  useArchive,
  { signal, temporaryRoot = tmpdir() } = {},
) {
  signal?.throwIfAborted();
  if (!Array.isArray(pages) || !pages.length || pages.length > 12)
    throw Error("Invalid delivery page count.");
  const names = new Set();
  let total = 0;
  const decoded = pages.map((page) => {
    if (
      !/^[a-zA-Z0-9_-]{1,160}\.png$/.test(page.filename || "") ||
      names.has(page.filename) ||
      typeof page.content !== "string" ||
      page.content.length > Math.ceil(maximumArchiveBytes / 3) * 4 ||
      !Number.isSafeInteger(page.width) ||
      !Number.isSafeInteger(page.height) ||
      page.width < 1 ||
      page.height < 1 ||
      page.width > 2400 ||
      page.height > 3200
    )
      throw Error("Invalid delivery archive page.");
    names.add(page.filename);
    const bytes = Buffer.from(page.content, "base64");
    total += bytes.length;
    if (
      bytes.toString("base64") !== page.content ||
      bytes.length < 24 ||
      bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      bytes.toString("ascii", 12, 16) !== "IHDR" ||
      bytes.readUInt32BE(16) !== page.width ||
      bytes.readUInt32BE(20) !== page.height ||
      total > maximumArchiveBytes
    )
      throw Error("Invalid delivery archive content.");
    return { filename: page.filename, bytes };
  });
  const key = randomBytes(32),
    nonce = randomBytes(12);
  const aad = Buffer.from("vizha-private-delivery-archive-v1");
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(aad);
  const readers = new Set();
  let active = true;
  const zip = new yazl.ZipFile();
  let length = 0;
  const sha256 = createHash("sha256"),
    md5 = createHash("md5");
  const measure = new Transform({
    transform(chunk, encoding, callback) {
      length += chunk.length;
      if (length > maximumArchiveBytes)
        return callback(Error("Delivery archive exceeds its storage budget."));
      sha256.update(chunk);
      md5.update(chunk);
      callback(null, chunk);
    },
  });
  const fail = (error) => zip.outputStream.destroy(error);
  zip.on("error", fail);
  let directory;
  try {
    directory = await mkdtemp(join(temporaryRoot, "vizha-delivery-"));
    const path = join(directory, "archive.enc");
    await chmod(directory, 0o700);
    const writing = pipeline(
      zip.outputStream,
      measure,
      cipher,
      createWriteStream(path, { flags: "wx", mode: 0o600 }),
      { signal },
    );
    try {
      for (const page of decoded)
        zip.addBuffer(page.bytes, page.filename, {
          compress: false,
          mtime: new Date(1980, 0, 1),
          forceDosTimestamp: true,
          mode: 0o100644,
        });
      zip.end();
    } catch (error) {
      zip.outputStream.destroy(error);
    }
    await writing;
    signal?.throwIfAborted();
    const tag = cipher.getAuthTag();
    const open = () => {
      if (!active) throw Error("The private archive has been released.");
      signal?.throwIfAborted();
      const decipher = createDecipheriv("aes-256-gcm", key, nonce);
      decipher.setAAD(aad);
      decipher.setAuthTag(tag);
      const reader = Readable.from(
        (async function* () {
          const input = createReadStream(path, { signal });
          try {
            for await (const chunk of input) yield decipher.update(chunk);
            yield decipher.final();
          } finally {
            input.destroy();
            decipher.destroy();
          }
        })(),
        { objectMode: false },
      );
      readers.add(reader);
      reader.once("close", () => {
        readers.delete(reader);
        decipher.destroy();
      });
      return reader;
    };
    return await useArchive({
      open,
      bytes: length,
      sha256: sha256.digest("hex"),
      contentMD5: md5.digest("base64"),
      pages: pages.length,
    });
  } finally {
    active = false;
    for (const reader of readers) reader.destroy();
    key.fill(0);
    cipher.destroy();
    zip.outputStream.destroy();
    zip.removeListener("error", fail);
    if (directory) await rm(directory, { recursive: true, force: true });
  }
}
