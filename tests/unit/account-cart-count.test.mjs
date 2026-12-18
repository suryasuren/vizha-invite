import test from "node:test";
import assert from "node:assert/strict";
import { createAccountCart } from "../../src/features/personalization/account-cart.js";
import { createInvitation } from "../../src/features/personalization/storage.js";

const session = (user) =>
  user
    ? {
        user: { name: "Test User", email: "fixture@example.invalid", ...user },
        profile: null,
        needsOnboarding: true,
        environment: "staging",
      }
    : { user: null };

test("guest cart reads avoid protected requests and refresh after sign-in", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget();
  let invalidations = 0;
  window.addEventListener("vizha:session-invalidated", () => invalidations++);
  let user = null;
  const paths = [];
  const scope = {
    disposed: false,
    onDispose() {},
    listen() {},
    async fetch(path) {
      paths.push(path);
      return Response.json(
        path === "/api/session/"
          ? session(user)
          : { userId: user.id, revision: 0, items: [], products: [] },
      );
    },
  };
  try {
    const cart = createAccountCart(scope, () => {});
    await cart.ready;
    assert.deepEqual(paths, ["/api/session/"]);
    assert.equal(cart.authenticated, false);
    assert.equal(cart.error.status, 401);
    assert.equal(
      invalidations,
      0,
      "initial guest reads must not reload the page",
    );
    user = { id: "signed-in-user" };
    await cart.refresh();
    assert.deepEqual(paths, ["/api/session/", "/api/session/", "/api/cart/"]);
    assert.equal(cart.authenticated, true);
    user = null;
    await assert.rejects(cart.refresh(), { status: 401 });
    assert.equal(cart.authenticated, false);
    assert.equal(paths.at(-1), "/api/session/");
    assert.equal(
      invalidations,
      1,
      "expired authenticated pages must discard private UI",
    );
  } finally {
    globalThis.window = previousWindow;
  }
});

test("checkout contact follows the signed-in profile and never crosses cart owners", async (t) => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget();
  t.after(() => {
    globalThis.window = previousWindow;
  });
  const profile = {
    name: "Saved Name",
    mobile: "+919876543210",
    whatsapp_mobile: "+919123456789",
    state: "Tamil Nadu",
    onboarding_completed_at: "2026-01-01T00:00:00.000Z",
  };
  let userId = "account-a";
  const scope = {
    disposed: false,
    onDispose() {},
    listen() {},
    async fetch(path) {
      return Response.json(
        path === "/api/session/"
          ? { ...session({ id: "account-a" }), profile, needsOnboarding: false }
          : { userId, items: [], products: [], revision: 0 },
      );
    },
  };
  const cart = createAccountCart(scope, () => {});
  await cart.ready;
  assert.deepEqual(cart.checkoutContact, {
    userId,
    name: profile.name,
    email: "fixture@example.invalid",
    phone: profile.whatsapp_mobile,
    country: "IN",
    state: profile.state,
  });
  profile.name = "Updated Name";
  profile.whatsapp_mobile = "";
  await cart.refresh();
  assert.equal(cart.checkoutContact.name, profile.name);
  assert.equal(cart.checkoutContact.phone, profile.mobile);

  userId = "account-b";
  await assert.rejects(cart.refresh(), { status: 401 });
  assert.equal(cart.checkoutContact, null);
  const mismatched = createAccountCart(scope, () => {});
  await mismatched.ready;
  assert.equal(mismatched.error.status, 401);
  assert.equal(mismatched.checkoutContact, null);
});

test("account changes and revoked mutations invalidate private state; disposed queues cannot write", async (t) => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget();
  t.after(() => {
    globalThis.window = previousWindow;
  });
  for (const scenario of ["changed-owner", "revoked-write", "disposed-queue"]) {
    let invalidations = 0;
    const invalidated = () => invalidations++;
    window.addEventListener("vizha:session-invalidated", invalidated);
    const saved = createInvitation(1, "ta", {});
    let userId = "original-owner";
    let status = 200;
    let writes = 0;
    let release;
    let firstWrite;
    const scope = {
      disposed: false,
      onDispose() {},
      listen() {},
      async fetch(path, { method }) {
        if (method !== "GET") {
          writes++;
          if (scenario === "disposed-queue") {
            firstWrite?.();
            await new Promise((resolve) => {
              release = resolve;
            });
          }
        }
        return Response.json(
          status !== 200
            ? { error: "Session expired" }
            : path === "/api/session/"
              ? session({ id: userId })
              : { userId, items: [saved], products: [], revision: 1 },
          { status },
        );
      },
    };
    const cart = createAccountCart(scope, () => {});
    await cart.ready;
    if (scenario === "changed-owner") {
      userId = "replacement-owner";
      await assert.rejects(cart.refresh(), { status: 401 });
    } else if (scenario === "revoked-write") {
      status = 401;
      await assert.rejects(cart.remove(saved.id), { status: 401 });
    } else {
      const started = new Promise((resolve) => {
        firstWrite = resolve;
      });
      const first = cart.remove(saved.id);
      await started;
      const second = cart.remove(saved.id);
      scope.disposed = true;
      release();
      await first;
      await assert.rejects(second, { name: "AbortError" });
      assert.equal(writes, 1);
    }
    if (scenario !== "disposed-queue") {
      assert.equal(invalidations, 1, scenario);
      assert.equal(cart.authenticated, false);
      assert.equal(cart.item(saved.id), null);
      assert.throws(() => cart.list());
    }
    window.removeEventListener("vizha:session-invalidated", invalidated);
  }
});

test("cart count follows confirmed server snapshots, handles failures and cleans up", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget();
  const first = createInvitation(1, "ta", {});
  first.updatedAt = Date.parse("2026-11-15T00:00:00.000Z");
  const second = createInvitation(1, "ta", {});
  second.updatedAt = Date.parse("2026-11-15T00:01:00.000Z");
  let saved = [first];
  let status = 200;
  const cleanups = [];
  const scope = {
    disposed: false,
    onDispose: (fn) => cleanups.push(fn),
    listen() {},
    async fetch(path) {
      if (path === "/api/session/" && status === 200)
        return Response.json(session({ id: "test-user" }));
      return Response.json(
        status === 200
          ? { userId: "test-user", revision: 1, items: saved, products: [] }
          : { error: "Test request failure" },
        { status },
      );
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
    assert.equal(
      counts.at(-1),
      null,
      "failed refresh must not show a stale count",
    );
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

test("focus refresh reports failure and recovery, but never updates a disposed page", async () => {
  const previousWindow = globalThis.window;
  const target = new EventTarget();
  globalThis.window = target;
  let fail = false;
  let release;
  let held;
  const scope = {
    disposed: false,
    onDispose() {},
    listen: (node, event, listener) => node.addEventListener(event, listener),
    async fetch(path) {
      if (held) await held;
      return Response.json(
        fail
          ? { error: "Temporarily unavailable" }
          : path === "/api/session/"
            ? session({ id: "focus-test" })
            : { userId: "focus-test", revision: 1, items: [], products: [] },
        { status: fail ? 503 : 200 },
      );
    },
  };
  const nextRefresh = () =>
    new Promise((resolve) =>
      target.addEventListener("vizha:cart-loaded", resolve, { once: true }),
    );
  try {
    const cart = createAccountCart(scope, () => {});
    await cart.ready;
    fail = true;
    const failed = nextRefresh();
    target.dispatchEvent(new Event("focus"));
    await failed;
    assert.equal(cart.error.status, 503);
    assert.throws(() => cart.list(), /Temporarily unavailable/);
    fail = false;
    const recovered = nextRefresh();
    target.dispatchEvent(new Event("focus"));
    await recovered;
    assert.equal(cart.error, null);
    assert.deepEqual(cart.list(), []);
    let notifications = 0;
    target.addEventListener("vizha:cart-loaded", () => notifications++);
    held = new Promise((resolve) => {
      release = resolve;
    });
    target.dispatchEvent(new Event("focus"));
    scope.disposed = true;
    release();
    await cart.refresh();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(notifications, 0);
  } finally {
    globalThis.window = previousWindow;
  }
});

test("a submission during session startup freezes the sent wording and preserves newer typing", async (t) => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget();
  t.after(() => {
    globalThis.window = previousWindow;
  });
  let release, sent, beforeUnload;
  const userId = "startup-user";
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const scope = {
    disposed: false,
    onDispose() {},
    listen(target, name, fn) {
      if (name === "beforeunload") beforeUnload = fn;
    },
    async fetch(path, init) {
      if (path === "/api/session/") {
        await gate;
        return Response.json(session({ id: userId }));
      }
      if (init.method === "PUT") {
        sent = JSON.parse(init.body);
        return Response.json({
          userId,
          revision: 1,
          items: [{ ...sent.item, updatedAt: 1000 }],
          products: [],
        });
      }
      return Response.json({ userId, revision: 0, items: [], products: [] });
    },
  };
  const cart = createAccountCart(scope, () => {});
  const item = createInvitation(1, "ta", { heading: "Submitted" });
  const operation = cart.add(item);
  item.basic.heading = "Still typing";
  let protectedSave = false;
  beforeUnload({
    preventDefault() {
      protectedSave = true;
    },
  });
  assert(protectedSave);
  release();
  await operation;
  assert.equal(sent.item.basic.heading, "Submitted");
  assert.equal(cart.item(item.id).basic.heading, "Submitted");
  assert.equal(cart.working(item.id).basic.heading, "Still typing");
  assert.equal(item.cartRevision, 1000);
});
