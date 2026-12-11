import { mkdir, open, readFile, rename, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";

// Local test receipts only. Never use a hosted server's ephemeral filesystem as a ledger.
export async function sendPreviewOnce({
  message,
  folder,
  send,
  returnExisting = false,
}) {
  const digest = createHash("sha256")
    .update(JSON.stringify(message))
    .digest("hex");
  const key = `preview/${digest}`;
  let legacy;
  try {
    legacy = JSON.parse(await readFile(join(folder, "test-send.json"), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (legacy?.key === key)
    throw new Error(
      "This preview already has a send receipt. Check Resend before trying again.",
    );
  const receipts = join(folder, "test-receipts");
  await mkdir(receipts, { recursive: true, mode: 0o700 });
  const receipt = join(receipts, `${digest}.json`);
  let handle;
  try {
    handle = await open(receipt, "wx", 0o600);
  } catch (error) {
    if (error.code === "EEXIST") {
      if (returnExisting) {
        const existing = JSON.parse(await readFile(receipt, "utf8"));
        if (existing.key === key && existing.status === "accepted")
          return { id: existing.id, status: "already-accepted" };
      }
      throw new Error(
        "This preview was already submitted or may have been sent. Check Resend before trying again.",
      );
    }
    throw error;
  }
  try {
    await handle.writeFile(
      JSON.stringify({ key, status: "pending", at: new Date().toISOString() }),
    );
    await handle.sync();
  } finally {
    await handle.close();
  }
  // Any send failure keeps the pending receipt. A second process cannot re-send.
  const result = await send(message, key);
  const next = `${receipt}.${randomUUID()}.tmp`;
  await writeFile(next, JSON.stringify({ key, ...result }), { mode: 0o600 });
  await rename(next, receipt);
  return result;
}
