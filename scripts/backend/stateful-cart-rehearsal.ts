import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import {
  getCart,
  mutateCartItem,
  saveCart,
} from "../../src/server/commerce/cart";

/** Exercise generated accounts only, with a reproducible action sequence. */
export async function rehearseStatefulCart(
  pool: Pool,
  expectedDatabaseId: string,
) {
  assert.match(expectedDatabaseId, /^[a-f0-9-]{36}$/i);
  const identity = await pool.query(
    "SELECT environment,instance_id,current_user AS role FROM deployment_identity WHERE singleton=true",
  );
  assert.equal(identity.rows[0]?.environment, "staging");
  assert.equal(identity.rows[0]?.instance_id, expectedDatabaseId);
  assert.equal(identity.rows[0]?.role, "vizha_staging_app");
  const owners = [randomUUID(), randomUUID()];
  const emails = owners.map((id) => `stateful-${id}@example.invalid`);
  const keys = owners.map(() => randomUUID());
  const seeds = [0x7672026, 0x31a100, 0xdecafbad];
  const counts: Record<string, number> = {};
  let cleanupVerified = false;
  const started = performance.now();
  try {
    for (const [index, id] of owners.entries())
      await pool.query(
        'INSERT INTO users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)',
        [id, "Generated stateful acceptance", emails[index]],
      );
    for (const seed of seeds) {
      let random = seed;
      const next = () =>
        (random = (Math.imul(random, 1664525) + 1013904223) >>> 0);
      // Shuffle a balanced corpus so every operation is covered for each seed.
      const actions = Array.from({ length: 24 }, (_, index) => index % 6);
      for (let i = actions.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        [actions[i], actions[j]] = [actions[j], actions[i]];
      }
      for (const action of actions) {
        const index = next() % 2,
          owner = owners[index],
          other = owners[1 - index];
        const id = keys[index];
        const item = {
          version: 1,
          id,
          design: 1,
          language: "ta",
          origin: "basic",
          basic: { heading: `Generated fixture ${seed}-${action}` },
          updatedAt: 1,
        };
        let before = await getCart(pool, owner);
        if (!before.items.length) {
          await mutateCartItem(pool, owner, id, "PUT", {
            item,
            expectedUpdatedAt: null,
          });
          before = await getCart(pool, owner);
        }
        const otherBefore = await getCart(pool, other);
        const previous = before.items[0];
        let expectedRevision = before.revision;
        let expectedCount = 1;
        const label = [
          "valid-update",
          "stale-write",
          "foreign-delete",
          "malformed-write",
          "competing-writes",
          "delete-and-replay",
        ][action];
        if (action === 0) {
          await mutateCartItem(pool, owner, id, "PUT", {
            item,
            expectedUpdatedAt: previous.updatedAt,
          });
          expectedRevision++;
        } else if (action === 1) {
          await assert.rejects(
            mutateCartItem(pool, owner, id, "PUT", {
              item,
              expectedUpdatedAt: previous.updatedAt - 1,
            }),
            { status: 409, code: "CART_CONFLICT" },
          );
          await assert.rejects(
            saveCart(pool, owner, {
              revision: before.revision + 1,
              items: before.items,
            }),
            { status: 409, code: "CART_CONFLICT" },
          );
        } else if (action === 2) {
          await mutateCartItem(pool, other, id, "DELETE", {
            expectedUpdatedAt: previous.updatedAt,
          });
        } else if (action === 3) {
          for (const invalid of [
            null,
            [],
            { expectedUpdatedAt: "1", item },
            {
              expectedUpdatedAt: previous.updatedAt,
              item: { ...item, design: "1" },
            },
            {
              expectedUpdatedAt: previous.updatedAt,
              item: { ...item, id: "' OR 1=1--" },
            },
          ])
            await assert.rejects(
              mutateCartItem(pool, owner, id, "PUT", invalid),
              { status: 400 },
            );
        } else if (action === 4) {
          const outcomes = await Promise.allSettled(
            ["first", "second"].map((value) =>
              mutateCartItem(pool, owner, id, "PUT", {
                item: { ...item, basic: { heading: value } },
                expectedUpdatedAt: previous.updatedAt,
              }),
            ),
          );
          assert.equal(
            outcomes.filter((result) => result.status === "fulfilled").length,
            1,
          );
          const rejected = outcomes.find(
            (result) => result.status === "rejected",
          );
          assert(rejected?.status === "rejected");
          assert.equal(rejected.reason.code, "CART_CONFLICT");
          expectedRevision++;
        } else {
          await mutateCartItem(pool, owner, id, "DELETE", {
            expectedUpdatedAt: previous.updatedAt,
          });
          await mutateCartItem(pool, owner, id, "DELETE", {
            expectedUpdatedAt: previous.updatedAt,
          });
          expectedRevision++;
          expectedCount = 0;
        }
        const after = await getCart(pool, owner);
        assert.equal(after.revision, expectedRevision, label);
        assert.equal(after.items.length, expectedCount, label);
        assert.deepEqual(await getCart(pool, other), otherBefore, label);
        if ([1, 2, 3].includes(action)) assert.deepEqual(after, before, label);
        if ([0, 4].includes(action))
          assert(after.items[0].updatedAt > previous.updatedAt);
        if (action === 0)
          assert.equal(after.items[0].basic.heading, item.basic.heading);
        if (action === 4)
          assert(["first", "second"].includes(after.items[0].basic.heading));
        counts[label] = (counts[label] || 0) + 1;
      }
    }
  } finally {
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM orders WHERE user_id=ANY($1::text[])",
          [owners],
        )
      ).rows[0].n,
      0,
    );
    await pool.query(
      "DELETE FROM users WHERE id=ANY($1::text[]) AND email=ANY($2::text[])",
      [owners, emails],
    );
    for (const table of ["users", "carts"])
      assert.equal(
        (
          await pool.query(
            `SELECT count(*)::int AS n FROM ${table} WHERE ${table === "users" ? "id" : "user_id"}=ANY($1::text[])`,
            [owners],
          )
        ).rows[0].n,
        0,
      );
    cleanupVerified = true;
  }
  return {
    status: "PASS",
    checkedAt: new Date().toISOString(),
    seeds,
    transitions: 72,
    counts,
    cleanupVerified,
    durationMs: Math.round(performance.now() - started),
    scope:
      "Generated accounts against real staging PostgreSQL and application cart functions. No provider actions, emails, HTTP edge or exhaustive state-space claim.",
  };
}
