import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const compile = (source) =>
  `data:text/javascript;base64,${Buffer.from(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText).toString("base64")}`;
const motion = compile(
  await readFile(
    new URL("../../src/lib/view-motion.ts", import.meta.url),
    "utf8",
  ),
);
const source = (
  await readFile(
    new URL("../../src/lib/browser-scope.ts", import.meta.url),
    "utf8",
  )
).replace('"./view-motion"', JSON.stringify(motion));
const { BrowserScope } = await import(compile(source));
const { ViewMotion } = await import(motion);

test("motion uses the current preference before delayed media-query change events", (t) => {
  const previous = globalThis.window;
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  const subscription = new EventTarget();
  subscription.matches = false;
  let queries = 0,
    animations = 0;
  globalThis.window = {
    matchMedia: () => (++queries === 1 ? subscription : { matches: true }),
  };
  const motion = new ViewMotion();
  const element = {
    isConnected: true,
    animate() {
      animations++;
      return { cancel() {} };
    },
  };
  motion.enter(element);
  motion.move(element, "translateX(10px)", "indicator");
  assert.equal(animations, 0);
  motion.dispose();
});

test("a response arriving after caller abort or page disposal is discarded and its body cancelled", async (t) => {
  const previous = globalThis.window;
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  for (const reason of ["caller", "page"]) {
    const preference = new EventTarget();
    preference.matches = false;
    const caller = new AbortController();
    let scope,
      cancelled = 0;
    globalThis.window = {
      matchMedia: () => preference,
      fetch: async () => {
        if (reason === "caller") caller.abort();
        else scope.dispose();
        return new Response(
          new ReadableStream({
            cancel() {
              cancelled++;
            },
          }),
        );
      },
    };
    scope = new BrowserScope({}, () => {});
    try {
      await assert.rejects(
        scope.fetch("/api/orders/", { signal: caller.signal }),
        { name: "AbortError" },
      );
      assert.equal(cancelled, 1);
    } finally {
      scope.dispose();
    }
  }
});

test("disposal releases every resource even when exit and cleanup callbacks fail", async (t) => {
  const previous = globalThis.window;
  const active = new Set();
  let sequence = 0,
    signal,
    disconnected = 0,
    clicks = 0,
    exits = 0;
  const preference = new EventTarget();
  preference.matches = false;
  const browser = new EventTarget();
  Object.assign(browser, {
    matchMedia: () => preference,
    setTimeout: () => {
      const id = ++sequence;
      active.add(id);
      return id;
    },
    setInterval: () => {
      const id = ++sequence;
      active.add(id);
      return id;
    },
    requestAnimationFrame: () => {
      const id = ++sequence;
      active.add(id);
      return id;
    },
    clearTimeout: (id) => active.delete(id),
    clearInterval: (id) => active.delete(id),
    cancelAnimationFrame: (id) => active.delete(id),
    fetch: async (_, options) => {
      signal = options.signal;
      return {};
    },
  });
  globalThis.window = browser;
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  const logged = t.mock.method(console, "error", () => {});
  const revoked = t.mock.method(URL, "revokeObjectURL");
  const scope = new BrowserScope({}, () => {});
  const target = new EventTarget();
  scope.listen(target, "click", () => clicks++);
  scope.listen(browser, "pagehide", () => {
    exits++;
    assert.equal(scope.disposed, false, "draft flush runs before disposal");
    scope.dispose();
    throw Error("private draft text must not be logged");
  });
  scope.onDispose(() => {
    throw Error("broken cleanup");
  });
  scope.observe(
    class {
      disconnect() {
        disconnected++;
      }
    },
  );
  scope.setTimeout(() => {}, 100);
  scope.setInterval(() => {}, 100);
  scope.requestAnimationFrame(() => {});
  scope.createObjectURL(new Blob(["test"]));
  await scope.fetch("/api/cart/");
  target.dispatchEvent(new Event("click"));
  scope.dispose();
  scope.dispose();
  target.dispatchEvent(new Event("click"));
  assert.equal(clicks, 1);
  assert.equal(exits, 1);
  assert.equal(disconnected, 1);
  assert.equal(active.size, 0);
  assert.equal(signal.aborted, true);
  assert.equal(revoked.mock.callCount(), 1);
  assert.deepEqual(logged.mock.calls[0].arguments, [
    "Page cleanup failed",
    { callbacks: 2 },
  ]);
  assert.equal(logged.mock.callCount(), 1);
  let late = 0;
  scope.onDispose(() => late++);
  assert.equal(late, 1);
  assert.equal(
    scope.setTimeout(() => {}, 0),
    0,
  );
});

test("an old controller cannot remove a newer controller's exposed service", (t) => {
  const previous = globalThis.window;
  const preference = new EventTarget();
  preference.matches = false;
  globalThis.window = { matchMedia: () => preference };
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
  const old = new BrowserScope({}, () => {});
  const next = new BrowserScope({}, () => {});
  old.expose("Editor", { version: 1 });
  const current = { version: 2 };
  next.expose("Editor", current);
  old.dispose();
  assert.equal(window.Editor, current);
  old.expose("Editor", {});
  assert.equal(window.Editor, current);
  next.dispose();
  assert.equal(window.Editor, undefined);
});
