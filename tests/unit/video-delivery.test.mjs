import test from "node:test";
import assert from "node:assert/strict";
import { prepareVideoDelivery } from "../../src/server/delivery/prepare-video.js";
import { validateDeliveryPayload } from "../../src/server/delivery/payload-store.js";

const mp4 = Buffer.concat([
  Buffer.from([0, 0, 0, 24]),
  Buffer.from("ftyp"),
  Buffer.alloc(32),
]);
const task = {
  order: {
    id: "order-1",
    number: "VZH-2026-0001",
    customer: { name: "Asha <Bride>", email: "asha@example.test" },
  },
  item: {
    id: "6ef7a1e1-8c8a-42e4-b5d0-6081c1f5b5ad",
    origin: "video",
    design: 1000001,
    videoId: "publication-1",
    language: "en",
    fontStyle: "template",
    fields: { name: "Asha & Ravi" },
  },
  product: {
    id: 1000001,
    name: "Jasmine Wedding Invite",
    format: "video-invitation",
    videoId: "publication-1",
  },
};

test("paid video delivery attaches the rendered MP4 and escapes email content", async () => {
  let received;
  const prepared = await prepareVideoDelivery({
    ...task,
    render: async (...args) => {
      received = args;
      return mp4;
    },
  });
  assert.deepEqual(received, [
    "publication-1",
    { name: "Asha & Ravi" },
    "en",
    "template",
  ]);
  assert.equal(
    prepared.message.attachments[0].filename,
    "jasmine-wedding-invite-1080p.mp4",
  );
  assert.equal(prepared.message.attachments.length, 1);
  assert.equal(prepared.message.attachments[0].content_type, "video/mp4");
  assert.deepEqual(
    Buffer.from(prepared.message.attachments[0].content, "base64"),
    mp4,
  );
  assert.match(prepared.message.text, /MP4 · Full HD 1080p/);
  assert.doesNotMatch(prepared.message.text, /JPEG|PDF|PNG/);
  assert.match(prepared.message.html, /Asha &lt;Bride&gt;/);
  assert.doesNotThrow(() => validateDeliveryPayload(prepared));
});

test("video delivery rejects a mismatched product and malformed MP4", async () => {
  await assert.rejects(
    prepareVideoDelivery({
      ...task,
      render: async () => mp4,
      product: { ...task.product, id: 10 },
    }),
    /incomplete/,
  );
  await assert.rejects(
    prepareVideoDelivery({
      ...task,
      render: async () => Buffer.from("not a video"),
    }),
    /valid MP4/,
  );
});

test("video attachments fit the encoded email budget and keep bounded names", async () => {
  const prepared = await prepareVideoDelivery({
    ...task,
    product: { ...task.product, name: "A".repeat(200) },
    render: async () => mp4,
  });
  assert.doesNotThrow(() => validateDeliveryPayload(prepared));
  await assert.rejects(
    prepareVideoDelivery({
      ...task,
      render: async () => Buffer.concat([mp4, Buffer.alloc(14 * 1024 ** 2)]),
    }),
    /size limit/,
  );
});

test("an e-invitation or mismatched video publication cannot supply an MP4", async () => {
  let calls = 0;
  for (const patch of [
    { item: { ...task.item, origin: "basic" } },
    { product: { ...task.product, format: undefined } },
    { item: { ...task.item, videoId: "" } },
    { product: { ...task.product, format: "digital-e-invitation" } },
    {
      product: {
        ...task.product,
        format: "video-invitation",
        videoId: "other-publication",
      },
    },
  ]) {
    await assert.rejects(
      prepareVideoDelivery({
        ...task,
        ...patch,
        render: async () => {
          calls++;
          return mp4;
        },
      }),
      /incomplete/,
    );
  }
  assert.equal(calls, 0);
});
