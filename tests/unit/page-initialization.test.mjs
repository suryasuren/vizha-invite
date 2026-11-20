import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(
  new URL("../../src/lib/page-initialization.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { initializePage } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
};
const flush = () => new Promise((resolve) => setImmediate(resolve));
function fixture(t) {
  const cleanups = [];
  const done = deferred();
  const state = { ready: 0, errors: [], initialized: 0 };
  const scope = {
    disposed: false,
    onDispose: (callback) => cleanups.push(callback),
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      cleanups.forEach((callback) => callback());
    },
  };
  t.after(() => scope.dispose());
  return {
    state,
    done: done.promise,
    scope,
    options: {
      scope,
      load: async () => ({ initialize: () => state.initialized++ }),
      styles: Promise.resolve(),
      timeoutMs: 40,
      onReady: () => {
        state.ready++;
        done.resolve();
      },
      onError: (error) => {
        state.errors.push(error);
        done.resolve();
      },
    },
  };
}

test("page readiness waits for both styles and controller completion", async (t) => {
  const f = fixture(t),
    styles = deferred(),
    controller = deferred();
  initializePage({
    ...f.options,
    styles: styles.promise,
    timeoutMs: 1000,
    load: async () => ({
      initialize() {
        f.state.initialized++;
        return controller.promise;
      },
    }),
  });
  await flush();
  assert.equal(f.state.initialized, 0);
  styles.resolve();
  await flush();
  assert.equal(f.state.initialized, 1);
  assert.equal(f.state.ready, 0);
  controller.resolve();
  await f.done;
  assert.equal(f.state.ready, 1);
  assert.deepEqual(f.state.errors, []);
  assert.equal(f.scope.disposed, false);
});

test("stalled modules time out and a late download cannot initialize the page", async (t) => {
  const f = fixture(t),
    pendingModule = deferred();
  initializePage({ ...f.options, load: () => pendingModule.promise });
  await f.done;
  assert.equal(f.scope.disposed, true);
  assert.match(f.state.errors[0].message, /timed out/);
  pendingModule.resolve({ initialize: () => f.state.initialized++ });
  await flush();
  assert.equal(f.state.initialized, 0);
  assert.equal(f.state.ready, 0);
  assert.equal(f.state.errors.length, 1);
});

test("a stylesheet stall cannot leave page initialization waiting indefinitely", async (t) => {
  const f = fixture(t),
    styles = deferred();
  initializePage({ ...f.options, styles: styles.promise });
  await f.done;
  styles.resolve();
  await flush();
  assert.equal(f.scope.disposed, true);
  assert.equal(f.state.initialized, 0);
  assert.equal(f.state.ready, 0);
  assert.equal(f.state.errors.length, 1);
});

test("the deadline also covers an initializer that has already started", async (t) => {
  const f = fixture(t),
    controller = deferred();
  initializePage({
    ...f.options,
    load: async () => ({ initialize: () => controller.promise }),
  });
  await f.done;
  controller.resolve();
  await flush();
  assert.equal(f.scope.disposed, true);
  assert.equal(f.state.ready, 0);
  assert.equal(f.state.errors.length, 1);
});

test("navigation cancels pending initialization without a late error or ready event", async (t) => {
  const f = fixture(t),
    pendingModule = deferred();
  initializePage({ ...f.options, load: () => pendingModule.promise });
  f.scope.dispose();
  pendingModule.resolve({ initialize: () => f.state.initialized++ });
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual(f.state, { ready: 0, errors: [], initialized: 0 });
});

test("module and controller failures dispose the scope and report the original error once", async (t) => {
  for (const stage of ["load", "styles", "initialize"]) {
    const f = fixture(t),
      failure = new Error(stage);
    initializePage({
      ...f.options,
      styles: stage === "styles" ? Promise.reject(failure) : Promise.resolve(),
      load: () => {
        if (stage === "load") throw failure;
        return Promise.resolve({
          initialize() {
            if (stage === "initialize") throw failure;
          },
        });
      },
    });
    await f.done;
    assert.equal(f.scope.disposed, true);
    assert.deepEqual(f.state.errors, [failure]);
    assert.equal(f.state.ready, 0);
  }
});
