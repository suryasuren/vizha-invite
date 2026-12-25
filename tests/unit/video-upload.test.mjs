import test from "node:test";
import assert from "node:assert/strict";
import { adminRequestSchemas } from "../../src/server/admin/contracts.js";

test("video intake accepts a full part without a large regular expression", () => {
  const part = {
    action: "part",
    id: "63d1db24-ca75-40dd-b47b-a7ef16212563",
    index: 0,
    sha256: "0".repeat(64),
    base64: Buffer.alloc(3 * 1024 * 1024).toString("base64"),
  };
  const schema = adminRequestSchemas.adminVideoChange;
  assert(schema.safeParse(part).success);
  assert(!schema.safeParse({ ...part, base64: part.base64 + "AAAA" }).success);
  assert(!schema.safeParse({ ...part, index: 683 }).success);
});

test("video intake rejects extra client access and storage settings", () => {
  const input = {
    action: "start",
    title: "Draft",
    price: "799",
    bytes: 1200,
    sha256: "a".repeat(64),
  };
  const schema = adminRequestSchemas.adminVideoChange;
  assert(schema.safeParse(input).success);
  assert(!schema.safeParse({ ...input, access: "owner" }).success);
  assert(!schema.safeParse({ ...input, storage: "public" }).success);
  assert(!schema.safeParse({ ...input, bytes: 2 ** 31 + 1 }).success);
});
