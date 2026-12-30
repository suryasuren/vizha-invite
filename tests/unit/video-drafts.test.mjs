import assert from "node:assert/strict";
import test from "node:test";
import {
  readVideoDraft,
  writeVideoDraft,
} from "../../src/features/storefront/video-drafts.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("video invitation wording persists by invitation and restores bounded fields", () => {
  const storage = memoryStorage();
  const fields = {
    groom: "Arun",
    bride: "Mira",
    "placement:scene_1": "Venue",
  };

  assert.deepEqual(writeVideoDraft(storage, "wedding-one", fields), fields);
  assert.deepEqual(readVideoDraft(storage, "wedding-one"), fields);
  assert.equal(readVideoDraft(storage, "wedding-two"), undefined);
});

test("video drafts ignore invalid fields and reject unsupported records", () => {
  const storage = memoryStorage();
  storage.setItem(
    "vizha-video-invitation-draft-v1:invalid",
    JSON.stringify({ version: 2, fields: { groom: "Wrong version" } }),
  );
  assert.equal(readVideoDraft(storage, "invalid"), undefined);
  assert.deepEqual(
    writeVideoDraft(storage, "bounded", {
      groom: "M".repeat(150),
      nested: { value: "ignored" },
      "bad key!": "ignored",
    }),
    { groom: "M".repeat(100) },
  );
});
