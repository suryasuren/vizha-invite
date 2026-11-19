import assert from "node:assert/strict";
import test from "node:test";
import {
  createPhotoAccount,
  photoChunkBytes,
  photoDigest,
} from "../../src/features/studio/photo-account.js";

async function fixture() {
  const file = new File(
    [new Uint8Array(photoChunkBytes + 133).fill(42)],
    "photo.png",
    { type: "image/png" },
  );
  const upload = {
    id: "0691af40-5247-4634-b3f7-3d36c8dffdd4",
    sha256: await photoDigest(await file.arrayBuffer()),
    bytes: file.size,
    mimeType: file.type,
    name: file.name,
    chunkBytes: photoChunkBytes,
    parts: [],
    state: "pending",
  };
  const chunks = new Map(),
    calls = [];
  let dispose,
    losePart = false,
    loseCompletion = false,
    corrupt = false;
  const scope = {
    onDispose(callback) {
      dispose = callback;
    },
  };
  const transport = async (_scope, path, init) => {
    init.signal.throwIfAborted();
    calls.push([init.method, path]);
    const body = init.body ? JSON.parse(init.body) : undefined;
    const part = /\/chunks\/(\d)\/$/.exec(path)?.[1];
    if (part !== undefined && init.method === "PUT") {
      chunks.set(Number(part), body);
      if (!upload.parts.includes(Number(part))) upload.parts.push(Number(part));
      if (losePart) {
        losePart = false;
        throw Error("Lost chunk acknowledgement");
      }
    } else if (part !== undefined) {
      const result = structuredClone(chunks.get(Number(part)));
      if (corrupt) result.sha256 = "0".repeat(64);
      return result;
    } else if (path.endsWith("/complete/")) {
      assert.equal(chunks.size, 2);
      upload.state = "complete";
      if (loseCompletion) {
        loseCompletion = false;
        throw Error("Lost completion acknowledgement");
      }
    }
    return { upload: structuredClone(upload) };
  };
  return {
    file,
    upload,
    calls,
    chunks,
    client: createPhotoAccount(scope, transport),
    dispose: () => dispose(),
    losePart: () => {
      losePart = true;
    },
    loseCompletion: () => {
      loseCompletion = true;
    },
    corrupt: () => {
      corrupt = true;
    },
  };
}

test("customer progress counts acknowledged bytes and reaches 100 only after verification", async () => {
  const f = await fixture(),
    progress = [];
  const upload = await f.client.upload(f.file, (event) => progress.push(event));
  assert.equal(upload.state, "complete");
  assert.deepEqual(
    progress.map((event) => event.bytes),
    [0, photoChunkBytes, f.file.size, f.file.size],
  );
  assert.deepEqual(
    progress.map((event) => event.percent),
    [0, 99, 99, 100],
  );
  const downloaded = await f.client.download(upload);
  assert.deepEqual(await downloaded.arrayBuffer(), await f.file.arrayBuffer());
  f.corrupt();
  await assert.rejects(f.client.download(upload), /verified/);
});

test("reselecting a file resumes after a lost chunk acknowledgement without duplicating that chunk", async () => {
  const f = await fixture();
  f.losePart();
  await assert.rejects(f.client.upload(f.file), /Lost chunk/);
  assert.equal((await f.client.upload(f.file)).state, "complete");
  const chunks = f.calls.filter(([method]) => method === "PUT");
  assert.equal(chunks.length, 2);
  assert(chunks[0][1].endsWith("/chunks/0/"));
  assert(chunks[1][1].endsWith("/chunks/1/"));
});

test("lost completion and navigation cancellation preserve safe resumability", async () => {
  const f = await fixture();
  f.loseCompletion();
  const progress = [];
  await assert.rejects(
    f.client.upload(f.file, (event) => progress.push(event)),
    /Lost completion/,
  );
  assert(!progress.some((event) => event.percent === 100));
  assert.equal((await f.client.upload(f.file)).state, "complete");
  assert.equal(
    f.calls.filter(([, path]) => path.endsWith("/complete/")).length,
    1,
  );
  const cancelled = await fixture();
  await assert.rejects(
    cancelled.client.upload(cancelled.file, (event) => {
      if (event.bytes === photoChunkBytes) cancelled.dispose();
    }),
    { name: "AbortError" },
  );
  assert.equal(cancelled.chunks.size, 1);
  assert.equal(cancelled.upload.state, "pending");
});

test("mismatched resume identity and invalid files are refused before chunk transfer", async () => {
  const f = await fixture();
  f.upload.sha256 = "0".repeat(64);
  await assert.rejects(f.client.upload(f.file), /does not match/);
  assert.equal(f.chunks.size, 0);
  for (const file of [
    new File([], "empty.png", { type: "image/png" }),
    new File(["html"], "page.html", { type: "text/html" }),
    new File([new Uint8Array(5242881)], "large.png", { type: "image/png" }),
  ])
    await assert.rejects(f.client.upload(file), /Choose/);
});
