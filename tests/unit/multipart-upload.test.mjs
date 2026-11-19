import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  symlink,
  stat,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { uploadMultipart, partBytes } from "../../scripts/assets/multipart.mjs";
import { privateSource, uploadJournal } from "../../scripts/assets/upload.mjs";
const digest = (body, algorithm = "sha256") =>
  createHash(algorithm).update(body).digest("hex");
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), "vizha-multipart-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "design-assets"));
  const filename = path.join(root, "design-assets/source.psd");
  const bytes = Buffer.alloc(partBytes + 32123, 42);
  await writeFile(filename, bytes);
  const { identity } = await privateSource(root, "design-assets/source.psd");
  const journal = uploadJournal(path.join(root, "upload.json"));
  let object = null,
    creations = 0,
    completions = 0;
  const parts = new Map(),
    sent = [];
  const storage = {
    async verify() {
      if (!object) return false;
      assert.equal(digest(object), identity.sha256);
      return true;
    },
    async create() {
      creations++;
      return "owned-upload";
    },
    async list() {
      return [...parts].map(([PartNumber, Body]) => ({
        PartNumber,
        Size: Body.length,
        ETag: `"${digest(Body, "md5")}"`,
      }));
    },
    async part(_identity, _upload, number, body) {
      sent.push(number);
      parts.set(number, Buffer.from(body));
      return `"${digest(body, "md5")}"`;
    },
    async complete(_identity, _upload, records) {
      completions++;
      object = Buffer.concat(records.map((p) => parts.get(p.PartNumber)));
    },
    async abort() {
      parts.clear();
    },
  };
  return {
    root,
    filename,
    identity,
    journal,
    storage,
    sent,
    parts,
    counts: () => ({ creations, completions }),
    object: () => object,
  };
}

test("interrupted uploads resume verified remote parts and reserve 100% for checksum readback", async (t) => {
  const f = await fixture(t);
  const progress = [];
  await assert.rejects(
    uploadMultipart({
      ...f,
      progress: (event) => {
        progress.push(event);
        if (event.bytes === partBytes)
          throw Error("Process interrupted after remote acknowledgement");
      },
    }),
    /interrupted/,
  );
  assert(!progress.some((e) => e.percent === 100));
  assert.equal((await stat(path.join(f.root, "upload.json"))).mode & 0o077, 0);
  const result = await uploadMultipart({
    ...f,
    progress: (e) => progress.push(e),
  });
  assert.deepEqual(f.sent, [1, 2]);
  assert.equal(result.resumedParts, 1);
  assert.equal(result.uploadedParts, 1);
  assert.deepEqual(f.counts(), { creations: 1, completions: 1 });
  assert.deepEqual(f.object(), await readFile(f.filename));
  assert.equal(progress.at(-1).phase, "verified");
  assert.equal(progress.at(-1).percent, 100);
  assert.equal(await f.journal.read(), null);
  await uploadMultipart(f);
  assert.deepEqual(f.counts(), { creations: 1, completions: 1 });
});

test("lost part acknowledgements reconcile from R2 rather than sending completed chunks twice", async (t) => {
  const f = await fixture(t);
  const send = f.storage.part;
  let lost = true;
  f.storage.part = async (...args) => {
    const etag = await send(...args);
    if (lost) {
      lost = false;
      throw Error("Connection lost after upload");
    }
    return etag;
  };
  await assert.rejects(uploadMultipart(f), /Connection lost/);
  const result = await uploadMultipart(f);
  assert.equal(result.resumedParts, 1);
  assert.deepEqual(f.sent, [1, 2]);
});

test("lost completion acknowledgement is reconciled by full checksum and does not create a second object", async (t) => {
  const f = await fixture(t);
  const complete = f.storage.complete;
  f.storage.complete = async (...args) => {
    await complete(...args);
    throw Error("Acknowledgement lost");
  };
  assert.equal((await uploadMultipart(f)).verified, true);
  assert.deepEqual(f.counts(), { creations: 1, completions: 1 });
});

test("changed local content and mismatched resume identity cannot commit an object", async (t) => {
  const f = await fixture(t);
  await writeFile(f.filename, Buffer.alloc(f.identity.bytes, 43));
  await assert.rejects(uploadMultipart(f), /source changed/);
  assert.equal(f.counts().completions, 0);
  await assert.rejects(
    uploadMultipart({
      ...f,
      identity: { ...f.identity, bytes: f.identity.bytes - 1 },
    }),
    /source changed|checkpoint/,
  );
  const state = await f.journal.read();
  state.identity.bucket = "other-bucket";
  await f.journal.write(state);
  await assert.rejects(uploadMultipart(f), /checkpoint/);
});

test("cancelled work leaves resumable state and corrupt remote parts are safely replaced", async (t) => {
  const f = await fixture(t);
  const controller = new AbortController();
  await assert.rejects(
    uploadMultipart({
      ...f,
      signal: controller.signal,
      progress: (e) => {
        if (e.bytes === partBytes) controller.abort();
      },
    }),
    { name: "AbortError" },
  );
  assert.equal(f.counts().completions, 0);
  f.parts.set(1, Buffer.alloc(partBytes, 0));
  assert.equal((await uploadMultipart(f)).verified, true);
  assert.deepEqual(f.sent, [1, 1, 2]);
});

test("private upload source selection rejects traversal and symlinks", async (t) => {
  const f = await fixture(t);
  await symlink(f.filename, path.join(f.root, "design-assets/link.psd"));
  for (const source of [
    "../secret",
    "public/assets/photo.png",
    "design-assets/../secret",
    "design-assets/link.psd",
  ])
    await assert.rejects(privateSource(f.root, source));
});

test("an expired multipart session restarts without trusting stale parts", async (t) => {
  const f = await fixture(t);
  await assert.rejects(
    uploadMultipart({
      ...f,
      progress: (event) => {
        if (event.bytes === partBytes) throw Error("interrupted");
      },
    }),
    /interrupted/,
  );
  f.parts.clear();
  f.storage.list = async () => {
    throw Object.assign(Error("Expired"), { name: "NoSuchUpload" });
  };
  const result = await uploadMultipart(f);
  assert.equal(result.resumedParts, 0);
  assert.equal(result.uploadedParts, 2);
  assert.deepEqual(f.counts(), { creations: 2, completions: 1 });
});

test("checkpoint failure aborts the newly allocated remote session", async (t) => {
  const f = await fixture(t);
  let aborted = 0;
  f.storage.abort = async () => {
    aborted++;
  };
  f.journal.write = async () => {
    throw Error("Disk full");
  };
  await assert.rejects(uploadMultipart(f), /Disk full/);
  assert.equal(aborted, 1);
  assert.equal(f.sent.length, 0);
  assert.equal(f.counts().completions, 0);
});

test("an unsuccessful conditional completion keeps its checkpoint and cannot report success", async (t) => {
  const f = await fixture(t);
  f.storage.complete = async () => {
    throw Error("Conditional write conflict");
  };
  const progress = [];
  await assert.rejects(
    uploadMultipart({ ...f, progress: (event) => progress.push(event) }),
    /Conditional write conflict/,
  );
  assert(await f.journal.read());
  assert.equal(f.object(), null);
  assert(!progress.some((event) => event.percent === 100));
});

test("unexpected duplicate remote part identities fail before any new upload", async (t) => {
  const f = await fixture(t);
  await assert.rejects(
    uploadMultipart({
      ...f,
      progress: (event) => {
        if (event.bytes === partBytes) throw Error("interrupted");
      },
    }),
    /interrupted/,
  );
  const list = f.storage.list;
  f.storage.list = async () => {
    const parts = await list();
    return [...parts, ...parts];
  };
  await assert.rejects(uploadMultipart(f), /Unexpected remote upload parts/);
  assert.deepEqual(f.sent, [1]);
  assert.equal(f.counts().completions, 0);
});
