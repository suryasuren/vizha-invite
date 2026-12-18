import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { BackendError } from "../environment";
import { TEMPLATE_CHUNK_BYTES } from "../../features/admin/contracts";
import { digest, type TemplateStorage } from "./storage";

const execute = promisify(execFile);
function scannerDatabase() {
  const directory =
    process.env.ADMIN_CLAMAV_DATABASE ||
    (process.env.APP_ENV !== "production" &&
    existsSync(".local/clamav/daily.cvd")
      ? resolve(".local/clamav")
      : "");
  return directory ? ["--database=" + directory] : [];
}
function scannerUnavailable() {
  return new BackendError(
    "Security scanning is unavailable. Retry when the scanner is ready.",
    503,
  );
}
// Refuse a new upload before transferring bytes if ClamAV is missing or
// the daily definition file is absent. The full scan checks freshness again.
export async function requireScanner() {
  try {
    const { stdout } = await execute(
      "clamscan",
      [...scannerDatabase(), "--version"],
      {
        env: { NODE_ENV: "production", PATH: process.env.PATH, LANG: "C" },
        timeout: 5000,
        killSignal: "SIGKILL",
        maxBuffer: 4096,
      },
    );
    if (!/^ClamAV [^/]+\/[0-9]+\//.test(stdout)) throw scannerUnavailable();
  } catch {
    throw scannerUnavailable();
  }
}
export async function scanPSD(path: string, timeout: number) {
  try {
    const { stdout, stderr } = await execute(
      "clamscan",
      [
        "--official-db-only=yes",
        "--fail-if-cvd-older-than=3",
        "--max-filesize=310M",
        "--max-scansize=620M",
        "--alert-exceeds-max=yes",
        "--max-scantime=0",
        "--no-summary",
        ...scannerDatabase(),
        path,
      ],
      {
        env: { NODE_ENV: "production", PATH: process.env.PATH, LANG: "C" },
        timeout,
        killSignal: "SIGKILL",
        maxBuffer: 16384,
      },
    );
    if (stdout.trim() !== path + ": OK" || stderr.trim())
      throw Error("Unconfirmed scan");
  } catch (error) {
    if ((error as { code?: number }).code === 1)
      throw new BackendError(
        "The file failed the security scan. Choose a different PSD.",
        400,
      );
    throw scannerUnavailable();
  }
}
export async function inspectPSD(path: string, timeout: number) {
  try {
    await execute(
      process.execPath,
      [
        "--max-old-space-size=192",
        resolve("src/server/admin/validate-psd.mjs"),
        path,
      ],
      {
        env: { NODE_ENV: "production" },
        timeout,
        killSignal: "SIGKILL",
        maxBuffer: 16384,
      },
    );
  } catch (error) {
    if ((error as { code?: number }).code === 2)
      throw new BackendError(
        "The PSD is damaged or unsupported. Re-save it in Photoshop and try again.",
        400,
      );
    throw new BackendError(
      "PSD validation could not finish. Retry or use a smaller file.",
      503,
    );
  }
}

type Source = {
  id: string;
  bytes: number;
  parts: Record<string, { sha256: string; bytes: number }>;
};
// Shared with preparation so the same bytes are checked at both boundaries.
export async function assemblePSD(
  storage: TemplateStorage,
  source: Source,
  path: string,
  remaining: () => number,
) {
  const file = await open(path, "wx", 0o600),
    hash = createHash("sha256");
  try {
    const count = Math.ceil(source.bytes / TEMPLATE_CHUNK_BYTES);
    for (let start = 0; start < count; start += 8) {
      remaining();
      const chunks = await Promise.all(
        Array.from({ length: Math.min(8, count - start) }, async (_, i) => {
          const part = start + i,
            expected = source.parts[String(part)];
          const bytes = await storage
            .read(source.id, part)
            .catch(async (error) => {
              // Immutable, authenticated reads are safe to retry. Integrity failures
              // below are never retried or ignored.
              const status = error?.$metadata?.httpStatusCode;
              if ((status && status < 500) || remaining() < 60000) throw error;
              return storage.read(source.id, part);
            });
          if (
            !expected ||
            !bytes ||
            bytes.length !==
              Math.min(
                TEMPLATE_CHUNK_BYTES,
                source.bytes - part * TEMPLATE_CHUNK_BYTES,
              ) ||
            bytes.length !== expected.bytes ||
            digest(bytes) !== expected.sha256
          )
            throw new BackendError(
              "The stored PSD failed its integrity check.",
              409,
            );
          return bytes;
        }),
      );
      for (const chunk of chunks) {
        hash.update(chunk);
        await file.writeFile(chunk);
      }
    }
  } finally {
    await file.close();
  }
  return hash.digest("hex");
}

export async function verifyPSD(
  storage: TemplateStorage,
  source: Source & { source_sha256: string },
) {
  const deadline = Date.now() + 180000;
  function remaining() {
    const ms = deadline - Date.now();
    if (ms <= 0)
      throw new BackendError(
        "PSD verification timed out. Retry this upload.",
        408,
      );
    return ms;
  }
  const dir = await mkdtemp(join(tmpdir(), "vizha-check-"));
  try {
    const path = join(dir, "source.psd");
    const hash = await assemblePSD(storage, source, path, remaining);
    if (hash !== source.source_sha256)
      throw new BackendError(
        "The stored PSD differs from the selected file. Discard this upload and start again.",
        409,
      );
    await scanPSD(path, Math.min(90000, remaining()));
    await inspectPSD(path, Math.min(30000, remaining()));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
