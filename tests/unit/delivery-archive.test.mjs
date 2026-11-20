import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import sharp from "sharp";
import { withDeliveryArchive } from "../../scripts/lib/delivery-archive.mjs";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const collect = async (stream) => {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
};
async function page(width = 40, height = 30) {
  const png = await sharp(randomBytes(width * height * 3), {
    raw: { width, height, channels: 3 },
  })
    .png()
    .toBuffer();
  return {
    filename: "invitation-page-01.png",
    width,
    height,
    content: png.toString("base64"),
  };
}

test("private deterministic ZIP retains every PNG byte and leaves no plaintext temporary file", async () => {
  const root = await mkdtemp(join(tmpdir(), "vizha-archive-test-"));
  const first = await page();
  const pages = [
    first,
    { ...(await page(60, 80)), filename: "invitation-page-02.png" },
  ];
  let retainedOpen;
  try {
    const inspect = async (archive) => {
      const entries = await readdir(root);
      assert.equal(entries.length, 1);
      const directory = join(root, entries[0]);
      assert.equal((await stat(directory)).mode & 0o777, 0o700);
      const path = join(directory, "archive.enc");
      assert.equal((await stat(path)).mode & 0o777, 0o600);
      const encrypted = await readFile(path);
      assert(!encrypted.includes(Buffer.from(first.content, "base64")));
      assert.notEqual(encrypted.readUInt32LE(0), 0x04034b50);
      const zip = await collect(archive.open());
      assert.equal(zip.length, archive.bytes);
      assert.equal(hash(zip), archive.sha256);
      assert.equal(
        createHash("md5").update(zip).digest("base64"),
        archive.contentMD5,
      );
      assert.deepEqual(await collect(archive.open()), zip);
      retainedOpen = archive.open;
      const checked = spawnSync(
        "python3",
        [
          "-c",
          [
            "import sys,io,zipfile,json,hashlib",
            "z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()))",
            "assert z.testzip() is None",
            "print(json.dumps([{'name':n,'sha256':hashlib.sha256(z.read(n)).hexdigest()} for n in z.namelist()]))",
          ].join("\n"),
        ],
        { input: zip, encoding: "utf8" },
      );
      assert.equal(checked.status, 0, checked.stderr);
      assert.deepEqual(
        JSON.parse(checked.stdout),
        pages.map((p) => ({
          name: p.filename,
          sha256: hash(Buffer.from(p.content, "base64")),
        })),
      );
      return archive.sha256;
    };
    const digest = await withDeliveryArchive(pages, inspect, {
      temporaryRoot: root,
    });
    assert.deepEqual(await readdir(root), []);
    assert.throws(() => retainedOpen(), /released/);
    assert.equal(
      await withDeliveryArchive(pages, inspect, { temporaryRoot: root }),
      digest,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("invalid pages, publication failure and cancellation never leave an archive behind", async () => {
  const root = await mkdtemp(join(tmpdir(), "vizha-archive-test-"));
  const valid = await page();
  try {
    for (const pages of [
      [],
      [valid, valid],
      [{ ...valid, filename: "../secret.png" }],
      [{ ...valid, content: "private invalid bytes" }],
      [{ ...valid, width: 1 }],
    ]) {
      await assert.rejects(
        withDeliveryArchive(
          pages,
          () => assert.fail("Invalid input accepted"),
          { temporaryRoot: root },
        ),
      );
      assert.deepEqual(await readdir(root), []);
    }
    await assert.rejects(
      withDeliveryArchive(
        [valid],
        () => {
          throw Error("Publisher unavailable");
        },
        { temporaryRoot: root },
      ),
      /Publisher/,
    );
    assert.deepEqual(await readdir(root), []);
    const controller = new AbortController();
    let reader;
    await assert.rejects(
      withDeliveryArchive(
        [valid],
        async (archive) => {
          reader = archive.open();
          controller.abort();
          await collect(reader);
        },
        { temporaryRoot: root, signal: controller.signal },
      ),
    );
    assert(reader.destroyed);
    assert.deepEqual(await readdir(root), []);
    await assert.rejects(
      withDeliveryArchive([valid], () => assert.fail(), {
        temporaryRoot: root,
        signal: AbortSignal.abort(),
      }),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
