import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import {
  transaction,
  assertDatabaseIdentity,
} from "../../src/server/database/pool";
import type { BackendConfig } from "../../src/server/environment";

test("overlapping identity checks share work without caching success or failure", async () => {
  const config = {
    databaseRole: "app",
    environment: "staging",
    databaseId: "test",
  } as BackendConfig;
  let calls = 0;
  let release!: (result: { rowCount: number }) => void;
  const pool = {
    query() {
      calls++;
      return new Promise<{ rowCount: number }>((resolve) => {
        release = resolve;
      });
    },
  } as unknown as Pool;
  const first = Array.from({ length: 100 }, () =>
    assertDatabaseIdentity(pool, config),
  );
  assert.equal(calls, 1);
  release({ rowCount: 1 });
  await Promise.all(first);
  const failure = assertDatabaseIdentity(pool, config);
  assert.equal(calls, 2, "Completed identity checks are not cached");
  release({ rowCount: 0 });
  await assert.rejects(failure, /identity mismatch/);
  const retry = assertDatabaseIdentity(pool, config);
  assert.equal(calls, 3, "Failure must allow a new verification");
  release({ rowCount: 1 });
  await retry;
});

test("identity checks never share across different expected identities or pools", async () => {
  const config = {
    databaseRole: "app",
    environment: "staging",
    databaseId: "test",
  } as BackendConfig;
  const values: unknown[][] = [];
  const makePool = () =>
    ({
      async query(_sql: string, args: unknown[]) {
        values.push(args);
        return { rowCount: args[1] === "staging" ? 1 : 0 };
      },
    }) as unknown as Pool;
  const pool = makePool();
  const results = await Promise.allSettled([
    assertDatabaseIdentity(pool, config),
    assertDatabaseIdentity(pool, { ...config, environment: "production" }),
    assertDatabaseIdentity(makePool(), config),
  ]);
  assert.equal(values.length, 3);
  assert.deepEqual(
    results.map((result) => result.status),
    ["fulfilled", "rejected", "fulfilled"],
  );
});

test("a failed identity query is retried after the database recovers", async () => {
  const config = {
    databaseRole: "app",
    environment: "staging",
    databaseId: "test",
  } as BackendConfig;
  let calls = 0;
  const pool = {
    async query() {
      if (++calls === 1) throw new Error("database unavailable");
      return { rowCount: 1 };
    },
  } as unknown as Pool;
  await assert.rejects(
    assertDatabaseIdentity(pool, config),
    /database unavailable/,
  );
  await assertDatabaseIdentity(pool, config);
  assert.equal(calls, 2);
});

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
