import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  observeSessionChanges,
  publishSessionChange,
  invalidateLocalSession,
} from "../../src/lib/browser/session-sync.js";

function fixture(t, { messaging = true, storage = true } = {}) {
  const values = new Map();
  const channels = [];
  const window = new EventTarget();
  window.localStorage = {
    getItem(key) {
      if (!storage) throw Error("Storage unavailable");
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (!storage) throw Error("Storage unavailable");
      values.set(key, value);
    },
  };
  class Channel extends EventTarget {
    constructor(name) {
      super();
      this.name = name;
      channels.push(this);
    }
    postMessage(value) {
      this.message = value;
    }
    close() {
      this.closed = true;
    }
  }
  const previousWindow = globalThis.window;
  const previousChannel = globalThis.BroadcastChannel;
  globalThis.window = window;
  globalThis.BroadcastChannel = messaging ? Channel : undefined;
  const cleanups = [];
  const scope = {
    disposed: false,
    listen(target, type, handler) {
      target.addEventListener(type, handler);
      cleanups.push(() => target.removeEventListener(type, handler));
    },
    onDispose(handler) {
      cleanups.push(handler);
    },
    dispose() {
      this.disposed = true;
      cleanups.reverse().forEach((fn) => fn());
    },
  };
  t.after(() => {
    scope.dispose();
    globalThis.window = previousWindow;
    globalThis.BroadcastChannel = previousChannel;
  });
  const dispatch = (type, details = {}) => {
    window.dispatchEvent(Object.assign(new Event(type), details));
  };
  return { scope, values, channels, dispatch };
}

test("session signals share only a token, deduplicate transports and release listeners", (t) => {
  const { scope, values, channels, dispatch } = fixture(t);
  let invalidations = 0;
  observeSessionChanges(scope, () => invalidations++);
  publishSessionChange();
  const [key, token] = [...values][0];
  assert.match(token, /^[0-9a-f-]{36}$/);
  assert.equal(channels[1].name, key);
  assert.equal(channels[1].message, token);
  assert.equal(channels[1].closed, true);
  channels[0].dispatchEvent(
    new MessageEvent("message", { data: { user: "private" } }),
  );
  dispatch("storage", { key: "unrelated", newValue: token });
  assert.equal(invalidations, 0);
  channels[0].dispatchEvent(new MessageEvent("message", { data: token }));
  dispatch("storage", { key, newValue: token });
  dispatch("focus");
  assert.equal(invalidations, 0, "the publishing tab owns its own navigation");
  const remote = randomUUID();
  values.set(key, remote);
  channels[0].dispatchEvent(new MessageEvent("message", { data: remote }));
  dispatch("storage", { key, newValue: remote });
  dispatch("focus");
  assert.equal(invalidations, 1);
  invalidateLocalSession();
  assert.equal(invalidations, 2);
  scope.dispose();
  assert.equal(channels[0].closed, true);
  dispatch("storage", { key, newValue: randomUUID() });
  invalidateLocalSession();
  assert.equal(invalidations, 2);
});

test("storage fallback recovers missed signals on focus and restored pages without reload loops", (t) => {
  const { scope, values, dispatch } = fixture(t, { messaging: false });
  publishSessionChange();
  const key = [...values.keys()][0];
  let invalidations = 0;
  observeSessionChanges(scope, () => invalidations++);
  dispatch("focus");
  assert.equal(
    invalidations,
    0,
    "the token present at mount is already acknowledged",
  );
  values.set(key, randomUUID());
  dispatch("focus");
  assert.equal(invalidations, 1);
  values.set(key, randomUUID());
  dispatch("pageshow", { persisted: false });
  assert.equal(invalidations, 1);
  dispatch("pageshow", { persisted: true });
  assert.equal(invalidations, 2);
  dispatch("storage", { key, newValue: randomUUID() });
  assert.equal(invalidations, 3);
});

test("restricted storage and absent messaging do not break local session invalidation", (t) => {
  const { scope, dispatch } = fixture(t, { messaging: false, storage: false });
  let invalidations = 0;
  assert.doesNotThrow(publishSessionChange);
  observeSessionChanges(scope, () => invalidations++);
  dispatch("focus");
  assert.equal(invalidations, 0);
  invalidateLocalSession();
  assert.equal(invalidations, 1);
});
