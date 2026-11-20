import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import { transaction } from "../../src/server/database/pool";

function fixture(failures: Record<string, Error> = {}) {
  const statements: string[] = [];
  const released: boolean[] = [];
  const client = {
    async query(sql: string) {
      statements.push(sql);
      if (failures[sql]) throw failures[sql];
      return { rows: [] };
    },
    release(discard: boolean) {
      released.push(discard);
    },
  };
  return {
    statements,
    released,
    client,
    pool: { connect: async () => client } as unknown as Pool,
  };
}

test("successful transaction commits once and releases a reusable connection", async () => {
  const f = fixture();
  assert.equal(
    await transaction(f.pool, async (client) => {
      await client.query("UPDATE example");
      return "saved";
    }),
    "saved",
  );
  assert.deepEqual(f.statements, ["BEGIN", "UPDATE example", "COMMIT"]);
  assert.deepEqual(f.released, [false]);
});

test("a failed operation rolls back and preserves the original failure", async () => {
  const f = fixture();
  const original = new Error("operation failed");
  await assert.rejects(
    transaction(f.pool, async () => {
      throw original;
    }),
    (error) => error === original,
  );
  assert.deepEqual(f.statements, ["BEGIN", "ROLLBACK"]);
  assert.deepEqual(f.released, [false]);
});

test("failed rollback evicts the connection and never replaces the original error", async () => {
  const f = fixture({ ROLLBACK: new Error("connection lost") });
  const original = new Error("operation failed");
  await assert.rejects(
    transaction(f.pool, async () => {
      throw original;
    }),
    (error) => error === original,
  );
  assert.deepEqual(f.statements, ["BEGIN", "ROLLBACK"]);
  assert.deepEqual(f.released, [true]);
});

test("ambiguous commit is never retried and a broken connection is discarded", async () => {
  const original = new Error("acknowledgement lost");
  const f = fixture({ COMMIT: original, ROLLBACK: new Error("closed") });
  let effects = 0;
  await assert.rejects(
    transaction(f.pool, async () => {
      effects++;
    }),
    (error) => error === original,
  );
  assert.equal(effects, 1);
  assert.deepEqual(f.statements, ["BEGIN", "COMMIT", "ROLLBACK"]);
  assert.deepEqual(f.released, [true]);
});

test("failed BEGIN never runs the action and releases the connection", async () => {
  const original = new Error("begin failed");
  const f = fixture({ BEGIN: original });
  let called = false;
  await assert.rejects(
    transaction(f.pool, async () => {
      called = true;
    }),
    (error) => error === original,
  );
  assert.equal(called, false);
  assert.deepEqual(f.statements, ["BEGIN", "ROLLBACK"]);
  assert.deepEqual(f.released, [false]);
});
