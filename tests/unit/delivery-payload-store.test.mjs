import { verifyDeliveryFiles } from "../../src/server/delivery/verify-files.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { mkdtemp, readFile, writeFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  deliveryPayloadStore,
  validateDeliveryPayload,
} from "../../src/server/delivery/payload-store.js";

const payload = () => ({
  itemId: randomUUID(),
  message: {
    to: "buyer@example.com",
    subject: "Invitation",
    html: "<p>Private wording</p>",
    text: "Private wording",
    attachments: [],
  },
});
const config = () => ({
  environment: "staging",
  storage: "local",
  dataKey: randomBytes(32).toString("hex"),
});

test("prepared payload storage is encrypted, immutable and readable after reopening", async () => {
  const root = await mkdtemp(join(tmpdir(), "vizha-payload-"));
  try {
    const settings = config(),
      store = deliveryPayloadStore(settings, root),
      id = randomUUID();
    assert.equal(await store.get(id), null);
    const values = Array.from({ length: 8 }, payload);
    const inserted = await Promise.all(
      values.map((value) => store.insert(id, value)),
    );
    assert.equal(inserted.filter(Boolean).length, 1);
    const winner = values[inserted.indexOf(true)];
    const disk = await readFile(join(root, id), "utf8");
    assert(
      !disk.includes("Private wording") && !disk.includes("buyer@example.com"),
    );
    assert.equal((await stat(join(root, id))).mode & 0o777, 0o600);
    assert.deepEqual(
      await deliveryPayloadStore(settings, root).get(id),
      winner,
    );
    assert.equal(await store.insert(id, payload()), false);
    assert.deepEqual(await store.get(id), winner);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("ciphertext corruption, wrong keys and swapping job payloads fail closed", async () => {
  const root = await mkdtemp(join(tmpdir(), "vizha-payload-"));
  try {
    const settings = config(),
      store = deliveryPayloadStore(settings, root),
      id = randomUUID();
    await store.insert(id, payload());
    const ciphertext = await readFile(join(root, id), "utf8"),
      other = randomUUID();
    await writeFile(join(root, other), ciphertext);
    await assert.rejects(store.get(other), /could not be verified/);
    await assert.rejects(
      deliveryPayloadStore(config(), root).get(id),
      /could not be verified/,
    );
    const corrupted = Buffer.from(ciphertext.split(".")[2], "base64");
    corrupted[corrupted.length - 1] ^= 1;
    await writeFile(
      join(root, id),
      `v1.initial.${corrupted.toString("base64")}`,
    );
    await assert.rejects(store.get(id), /could not be verified/);
    await assert.rejects(store.get("../escape"), /identifier/);
    await assert.rejects(store.insert("../escape", payload()), /identifier/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("key rotation writes with the new key and retains explicit read access to old records", async () => {
  const root = await mkdtemp(join(tmpdir(), "vizha-key-rotation-"));
  try {
    const oldSettings = { ...config(), keyId: "old" },
      newSettings = { ...config(), keyId: "new" };
    const oldStore = deliveryPayloadStore(oldSettings, root),
      oldId = randomUUID(),
      newId = randomUUID();
    const oldValue = payload(),
      newValue = payload();
    await oldStore.insert(oldId, oldValue);
    const rotated = deliveryPayloadStore(
      { ...newSettings, previousKeys: { old: oldSettings.dataKey } },
      root,
    );
    assert.deepEqual(await rotated.get(oldId), oldValue);
    await rotated.insert(newId, newValue);
    assert.match(await readFile(join(root, newId), "utf8"), /^v1\.new\./);
    assert.deepEqual(await rotated.get(newId), newValue);
    await assert.rejects(oldStore.get(newId), /could not be verified/);
    await assert.rejects(
      deliveryPayloadStore(newSettings, root).get(oldId),
      /could not be verified/,
    );
    const encoded = await readFile(join(root, oldId), "utf8");
    await writeFile(join(root, oldId), encoded.replace("v1.old.", "v1.new."));
    await assert.rejects(rotated.get(oldId), /could not be verified/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("private payload storage requires explicit configuration and bounded messages", () => {
  assert.throws(() =>
    deliveryPayloadStore(
      { ...config(), environment: "production" },
      "/tmp/unused",
    ),
  );
  assert.throws(() =>
    deliveryPayloadStore({ ...config(), dataKey: "" }, "/tmp/unused"),
  );
  assert.throws(() => deliveryPayloadStore(config()));
  for (const change of [
    { subject: "injected\r\nheader" },
    { html: "x".repeat(1024 * 1024 + 1) },
    {
      attachments: [
        {
          filename: "../private.png",
          content: "AAAA",
          content_type: "image/png",
        },
      ],
    },
    {
      attachments: [
        {
          filename: "page.png",
          content: "not-base64",
          content_type: "image/png",
        },
      ],
    },
  ]) {
    const value = payload();
    Object.assign(value.message, change);
    assert.throws(() => validateDeliveryPayload(value));
  }
});

test("stored deliveries reject mixed products and incomplete JPEG/PDF sets", () => {
  const jpeg = {
    filename: "invite.jpg",
    content_type: "image/jpeg",
    content: "AAAA",
  };
  const pdf = {
    filename: "invite.pdf",
    content_type: "application/pdf",
    content: "AAAA",
  };
  const video = {
    filename: "invite.mp4",
    content_type: "video/mp4",
    content: "AAAA",
  };
  const check = (attachments) => {
    const value = payload();
    value.message.attachments = attachments;
    validateDeliveryPayload(value);
  };
  for (const files of [
    [jpeg],
    [pdf],
    [jpeg, pdf, video],
    [video, jpeg],
    [jpeg, { ...pdf, content_type: "image/jpeg" }],
  ]) {
    assert.throws(() => check(files));
  }
  assert.doesNotThrow(() => check([jpeg, pdf]));
  assert.doesNotThrow(() => check([video]));
});

test("the catalogue type controls attachments on initial send and retry", () => {
  const card = "digital-e-invitation",
    video = "video-invitation";
  const mp4 = {
    filename: "temple-1080p.mp4",
    content_type: "video/mp4",
    content: Buffer.concat([
      Buffer.alloc(4),
      Buffer.from("ftyp"),
      Buffer.alloc(32),
    ]).toString("base64"),
  };
  const jpg = {
    filename: "page.jpg",
    content_type: "image/jpeg",
    content: "/9j/2Q==",
  };
  const pdf = {
    filename: "all.pdf",
    content_type: "application/pdf",
    content: Buffer.from("%PDF-1.3").toString("base64"),
  };
  const check = (format, attachments) =>
    verifyDeliveryFiles(format, { attachments, text: "", html: "" }, "test");
  assert.doesNotThrow(() => check(card, [jpg, pdf]));
  assert.doesNotThrow(() => check(video, [mp4]));
  for (const wrong of [
    [mp4],
    [jpg],
    [pdf],
    [mp4, pdf],
    [],
    [{ ...jpg, content: mp4.content }, pdf],
  ]) {
    assert.throws(() => check(card, wrong));
  }
  for (const wrong of [
    [jpg, pdf],
    [mp4, jpg],
    [],
    [{ ...mp4, content: jpg.content }],
  ]) {
    assert.throws(() => check(video, wrong));
  }
  assert.throws(() => check("other", [mp4]));
  const path = "/downloads/invitations/test/";
  const link = { text: path, html: path, attachments: [] };
  assert.doesNotThrow(() => verifyDeliveryFiles(card, link, "test"));
  assert.throws(() => verifyDeliveryFiles(card, link, "other"));
  assert.throws(() => verifyDeliveryFiles(video, link, "test"));
});
