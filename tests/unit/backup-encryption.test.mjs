import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mkdtemp,
  readFile,
  writeFile,
  rm,
  stat,
  access,
  symlink,
  mkdir,
} from "node:fs/promises";
import { Readable } from "node:stream";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  backupRecipients,
  backupIdentity,
  encryptBackupStream,
  encryptBackupProcess,
  decryptBackup,
} from "../../scripts/backend/backup-encryption.mjs";
const run = promisify(execFile),
  keygen = resolve(".local/tools/age/age-keygen");
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "vizha-age-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { stdout } = await run(keygen, []);
  const identity = Buffer.from(stdout);
  return {
    root,
    identity,
    recipient: /^# public key: (age1\w+)$/m.exec(stdout)?.[1],
  };
}
// The real pinned binary is required: missing encryption tooling must fail CI.
test("encrypted backup authenticates original bytes and uses private files", async (t) => {
  const f = await fixture(t),
    source = Buffer.from("generated backup fixture\n"),
    encrypted = join(f.root, "database.age"),
    restored = join(f.root, "restored.dump");
  assert(f.recipient);
  await encryptBackupStream(Readable.from([source]), encrypted, [f.recipient]);
  assert.equal((await stat(encrypted)).mode & 0o077, 0);
  assert(!(await readFile(encrypted)).includes(source));
  await decryptBackup(encrypted, restored, f.identity);
  assert.deepEqual(await readFile(restored), source);
});
test("tampering and wrong keys cannot leave a plaintext recovery file", async (t) => {
  const f = await fixture(t),
    other = await fixture(t),
    encrypted = join(f.root, "database.age");
  await encryptBackupStream(
    Readable.from([Buffer.alloc(180000, 42)]),
    encrypted,
    [f.recipient],
  );
  const bad = join(f.root, "wrong.dump");
  await assert.rejects(decryptBackup(encrypted, bad, other.identity));
  await assert.rejects(access(bad));
  const bytes = await readFile(encrypted);
  bytes[bytes.length - 1] ^= 1;
  await writeFile(encrypted, bytes);
  await assert.rejects(decryptBackup(encrypted, bad, f.identity));
  await assert.rejects(access(bad));
});
test("failed producer and cancelled encryption publish no backup", async (t) => {
  const f = await fixture(t),
    encrypted = join(f.root, "failed.age");
  await assert.rejects(
    encryptBackupProcess(
      process.execPath,
      ["-e", "process.stdout.write('fixture');process.exitCode=1"],
      process.env,
      encrypted,
      [f.recipient],
    ),
  );
  await assert.rejects(access(encrypted));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    encryptBackupStream(
      Readable.from([Buffer.alloc(10)]),
      encrypted,
      [f.recipient],
      { signal: controller.signal },
    ),
  );
  await assert.rejects(access(encrypted));
});
test("backup output never overwrites an existing file and recovery rejects public keys", async (t) => {
  const f = await fixture(t),
    path = join(f.root, "existing");
  await writeFile(path, "keep");
  await assert.rejects(
    encryptBackupStream(Readable.from([Buffer.from("change")]), path, [
      f.recipient,
    ]),
  );
  assert.equal(await readFile(path, "utf8"), "keep");
  await assert.rejects(
    decryptBackup(path, join(f.root, "out"), Buffer.from(f.recipient)),
  );
  for (const value of ["", "not-a-recipient", `${f.recipient},${f.recipient}`])
    assert.throws(() => backupRecipients({ STAGING_BACKUP_RECIPIENTS: value }));
});
test("recovery identities require private file permissions", async (t) => {
  const f = await fixture(t),
    path = join(f.root, "identity");
  await writeFile(path, f.identity, { mode: 0o644 });
  await assert.rejects(backupIdentity({ STAGING_BACKUP_IDENTITY_FILE: path }));
});
test("recovery refuses keys stored alongside backup archives", async (t) => {
  const f = await fixture(t);
  const root = resolve(".local/backups");
  await mkdir(root, { recursive: true, mode: 0o700 });
  const directory = await mkdtemp(join(root, "generated-key-location-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "identity");
  await writeFile(path, f.identity, { mode: 0o600 });
  await assert.rejects(
    backupIdentity({ STAGING_BACKUP_IDENTITY_FILE: path }),
    /outside the backup/,
  );
});
test("recovery reads private owner files but refuses symlinks and oversized identities", async (t) => {
  const f = await fixture(t),
    path = join(f.root, "identity"),
    link = join(f.root, "link");
  await writeFile(path, f.identity, { mode: 0o600 });
  const loaded = await backupIdentity({ STAGING_BACKUP_IDENTITY_FILE: path });
  assert.deepEqual(loaded, f.identity);
  loaded.fill(0);
  await symlink(path, link);
  await assert.rejects(backupIdentity({ STAGING_BACKUP_IDENTITY_FILE: link }));
  await writeFile(path, Buffer.alloc(4097));
  await assert.rejects(backupIdentity({ STAGING_BACKUP_IDENTITY_FILE: path }));
});
test(
  "an interrupted stream stops encryption and removes its partial archive",
  { timeout: 5000 },
  async (t) => {
    const f = await fixture(t),
      output = join(f.root, "interrupted.age"),
      controller = new AbortController();
    const source = new Readable({
      read() {
        this.push(Buffer.alloc(4096));
      },
    });
    const operation = encryptBackupStream(source, output, [f.recipient], {
      signal: controller.signal,
    });
    const timer = setTimeout(() => controller.abort(), 50);
    try {
      await assert.rejects(operation);
      await assert.rejects(access(output));
      assert(source.destroyed);
    } finally {
      clearTimeout(timer);
      source.destroy();
    }
  },
);
test("either approved recovery identity decrypts a two-recipient archive", async (t) => {
  const f = await fixture(t),
    other = await fixture(t),
    output = join(f.root, "shared.age"),
    source = Buffer.from("recovery fixture");
  await encryptBackupStream(Readable.from([source]), output, [
    f.recipient,
    other.recipient,
  ]);
  for (const [index, identity] of [f.identity, other.identity].entries()) {
    const target = join(f.root, `recovered-${index}`);
    await decryptBackup(output, target, identity);
    assert.deepEqual(await readFile(target), source);
  }
});
