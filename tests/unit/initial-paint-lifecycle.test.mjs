import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(
  new URL("../../src/lib/after-initial-paint.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

function fixture({ complete = false } = {}) {
  const timers = new Map(),
    listeners = new Map(),
    observers = [];
  let nextTimer = 0,
    decodes = 0;
  const image = {
    complete,
    decode: async () => {
      decodes++;
    },
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type, fn) => {
      if (listeners.get(type) === fn) listeners.delete(type);
    },
  };
  const context = {
    exports: {},
    AbortController,
    document: { querySelectorAll: () => [image] },
    requestAnimationFrame: (fn) => queueMicrotask(fn),
    setTimeout: (fn, ms) => {
      timers.set(++nextTimer, { fn, ms });
      return nextTimer;
    },
    clearTimeout: (id) => timers.delete(id),
    PerformanceObserver: class {
      constructor(callback) {
        this.callback = callback;
        observers.push(this);
      }
      observe() {
        this.active = true;
      }
      disconnect() {
        this.active = false;
      }
    },
  };
  runInNewContext(compiled, context);
  const start = context.exports.afterInitialPaint;
  function tick(ms) {
    for (const [id, timer] of [...timers])
      if (timer.ms <= ms) {
        timers.delete(id);
        timer.fn();
      }
  }
  async function flush() {
    for (let i = 0; i < 20; i++) {
      await Promise.resolve();
      tick(0);
    }
  }
  return {
    start,
    tick,
    flush,
    image,
    listeners,
    observers,
    timers,
    decodes: () => decodes,
  };
}

test("the startup deadline releases stalled image observers and event handlers", async () => {
  const f = fixture();
  const first = f.start();
  assert.equal(f.start(), first, "Startup callers share the same wait");
  assert.equal(f.observers.length, 1);
  assert.equal(f.listeners.size, 2);
  f.tick(2000);
  await f.flush();
  await first;
  assert.equal(f.listeners.size, 0);
  assert.equal(f.observers[0].active, false);
  assert.equal(f.timers.size, 0);
  await f.start();
  assert.equal(
    f.observers.length,
    1,
    "Later navigation does not create another observer",
  );
});

test("a painted LCP image releases the load fallback and startup timer", async () => {
  const f = fixture();
  const ready = f.start();
  f.observers[0].callback({ getEntries: () => [{ element: f.image }] });
  await f.flush();
  await ready;
  assert.equal(f.listeners.size, 0);
  assert.equal(f.observers[0].active, false);
  assert.equal(f.timers.size, 0);
  assert.equal(f.decodes(), 0);
});

test("an image error releases startup without waiting for its deadline", async () => {
  const f = fixture();
  const ready = f.start();
  f.listeners.get("error")();
  await f.flush();
  await ready;
  assert.equal(f.listeners.size, 0);
  assert.equal(f.observers[0].active, false);
  assert.equal(f.timers.size, 0);
});

test("cached non-LCP images use decoded frames and then release the observer", async () => {
  const f = fixture({ complete: true });
  const ready = f.start();
  await f.flush();
  await ready;
  assert.equal(f.decodes(), 1);
  assert.equal(f.observers[0].active, false);
  assert.equal(f.timers.size, 0);
});
