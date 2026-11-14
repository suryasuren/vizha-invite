import test from "node:test";
import assert from "node:assert/strict";
import { createAccountCart } from "../../src/features/personalization/account-cart.js";
import { createInvitation } from "../../src/features/personalization/storage.js";

test("cart count follows confirmed server snapshots, handles failures and cleans up", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget();
  const first = createInvitation(1, "ta", {});
  first.updatedAt = "2026-11-15T00:00:00.000Z";
  const second = createInvitation(1, "ta", {});
  second.updatedAt = "2026-11-15T00:01:00.000Z";
  let saved = [first];
  let status = 200;
  const cleanups = [];
  const scope = {
    disposed: false,
    onDispose: (fn) => cleanups.push(fn),
    listen() {},
    async fetch() {
      return {
        ok: status === 200,
        status,
        json: async () =>
          status === 200
            ? { userId: "test-user", revision: 1, items: saved, products: [] }
            : { error: "Test request failure" },
      };
    },
  };
  try {
    const cart = createAccountCart(scope, () => {});
    const counts = [];
    const unsubscribe = cart.subscribeCount((count) => counts.push(count));
    assert.deepEqual(counts, [null]);
    await cart.ready;
    assert.deepEqual(counts, [null, 1]);
    saved = [first, second];
    await cart.add(second);
    assert.equal(counts.at(-1), 2);
    saved = [second];
    await cart.remove(first.id);
    assert.equal(counts.at(-1), 1);
    status = 500;
    await assert.rejects(cart.remove(second.id));
    assert.equal(counts.at(-1), 1, "failed removal must not decrement count");
    await assert.rejects(cart.refresh());
    assert.equal(counts.at(-1), null, "failed refresh must not show a stale count");
    status = 200;
    saved = [];
    await cart.refresh();
    assert.equal(counts.at(-1), 0);
    status = 401;
    await assert.rejects(cart.refresh());
    assert.equal(counts.at(-1), null);
    unsubscribe();
    const length = counts.length;
    status = 200;
    saved = [second];
    await cart.refresh();
    assert.equal(counts.length, length);
    let notified = 0;
    cart.subscribeCount(() => notified++);
    scope.disposed = true;
    cleanups.forEach((cleanup) => cleanup());
    await cart.refresh();
    assert.equal(notified, 1, "disposed subscribers must not receive updates");
  } finally {
    globalThis.window = previousWindow;
  }
});
