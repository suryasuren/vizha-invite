import { spawn } from "node:child_process";
import { open, realpath, rm } from "node:fs/promises";
import { constants } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { resolve, sep } from "node:path";

export function backupRecipients(env = process.env) {
  const recipients = (env.STAGING_BACKUP_RECIPIENTS || "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  if (
    !recipients.length ||
    recipients.length > 2 ||
    recipients.some((v) => !/^age1[0-9a-z]{58}$/.test(v)) ||
    new Set(recipients).size !== recipients.length
  )
    throw Error(
      "Configure one or two public age backup recipients before creating a backup.",
    );
  return recipients;
}
export const ageBinary = () =>
  process.env.AGE_BINARY || resolve(".local/tools/age/age");
function completion(child) {
  return new Promise((accept, reject) => {
    child.once("error", () => reject(Error("Backup process could not start")));
    child.once("close", (code) =>
      code === 0
        ? accept()
        : reject(Error("Backup process did not complete successfully")),
    );
  });
}
async function ageOutput(args, input, output, signal) {
  signal.throwIfAborted();
  const file = await open(output, "wx", 0o600);
  const child = spawn(ageBinary(), args, { stdio: ["pipe", "pipe", "ignore"] });
  const stop = () => child.kill("SIGKILL");
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  const tasks = [
    completion(child),
    pipeline(input, child.stdin, { signal }),
    pipeline(child.stdout, file.createWriteStream(), { signal }),
  ];
  let success = false;
  try {
    await Promise.all(tasks);
    success = true;
  } finally {
    signal.removeEventListener("abort", stop);
    if (!success) {
      stop();
      input.destroy();
      child.stdin.destroy();
      child.stdout.destroy();
    }
    await Promise.allSettled(tasks);
    await file.close().catch(() => {});
    if (!success) await rm(output, { force: true });
  }
}
export async function encryptBackupStream(
  input,
  output,
  recipients,
  { signal = AbortSignal.timeout(120000) } = {},
) {
  backupRecipients({ STAGING_BACKUP_RECIPIENTS: recipients.join(",") });
  return ageOutput(
    recipients.flatMap((recipient) => ["--recipient", recipient]),
    input,
    output,
    signal,
  );
}
export async function encryptBackupProcess(
  command,
  args,
  env,
  output,
  recipients,
) {
  backupRecipients({ STAGING_BACKUP_RECIPIENTS: recipients.join(",") });
  const signal = AbortSignal.timeout(120000);
  const child = spawn(command, args, {
    env,
    stdio: ["ignore", "pipe", "ignore"],
  });
  const done = completion(child);
  void done.catch(() => {});
  const stop = () => child.kill("SIGKILL");
  signal.addEventListener("abort", stop, { once: true });
  let encrypted = false;
  try {
    await encryptBackupStream(child.stdout, output, recipients, { signal });
    encrypted = true;
    await done;
  } catch {
    stop();
    child.stdout.destroy();
    await done.catch(() => {});
    if (encrypted) await rm(output, { force: true });
    throw Error(
      "Encrypted database backup failed; no usable archive was published.",
    );
  } finally {
    signal.removeEventListener("abort", stop);
  }
}
export async function backupIdentity(env = process.env) {
  const filename = env.STAGING_BACKUP_IDENTITY_FILE;
  if (!filename)
    throw Error(
      "A private recovery identity is required; never put it in a public environment variable.",
    );
  const identityPath = await realpath(filename);
  const backupRoot = await realpath(".local/backups").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return resolve(".local/backups");
  });
  if (identityPath === backupRoot || identityPath.startsWith(backupRoot + sep))
    throw Error(
      "Keep the recovery identity outside the backup archive directory.",
    );
  const file = await open(
    filename,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const info = await file.stat();
    if (
      !info.isFile() ||
      (info.mode & 0o077) !== 0 ||
      info.uid !== process.getuid() ||
      info.size > 4096 ||
      info.size < 10
    )
      throw Error(
        "Recovery identity must be a small owner-only regular file with mode 0600.",
      );
    const bytes = Buffer.alloc(4097);
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    if (bytesRead > 4096) {
      bytes.fill(0);
      throw Error("Recovery identity exceeds the size limit");
    }
    const identity = Buffer.from(bytes.subarray(0, bytesRead));
    bytes.fill(0);
    return identity;
  } finally {
    await file.close();
  }
}
export async function decryptBackup(
  archive,
  output,
  identity,
  { signal = AbortSignal.timeout(120000) } = {},
) {
  if (
    !Buffer.isBuffer(identity) ||
    identity.length > 4096 ||
    !identity.includes(Buffer.from("AGE-SECRET-KEY-1"))
  )
    throw Error("Invalid private recovery identity");
  return ageOutput(
    ["--decrypt", "--identity", "-", archive],
    Readable.from([identity]),
    output,
    signal,
  );
}
