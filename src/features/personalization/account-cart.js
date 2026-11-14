import { invitationStore, validateInvitation } from "./storage.js";

// Working edits may live in memory while navigating the editor. Committed cart
// data is read/written only through the authenticated API, never Web Storage.
const workingCopies = new Map();
let workingOwner = null;
export function clearAccountCart() {
  workingCopies.clear();
  workingOwner = null;
}

export function createAccountCart(scope, validateDocument) {
  const working = invitationStore(
    {
      getItem: (key) => workingCopies.get(key) ?? null,
      setItem: (key, value) => {
        workingCopies.delete(key);
        workingCopies.set(key, value);
        while (workingCopies.size > 10)
          workingCopies.delete(workingCopies.keys().next().value);
      },
      removeItem: (key) => workingCopies.delete(key),
      key: (index) => [...workingCopies.keys()][index] ?? null,
      get length() {
        return workingCopies.size;
      },
    },
    validateDocument,
  );
  let items = new Map(),
    revision = 0,
    products = [],
    owner = null;
  let reading = null,
    writeQueue = Promise.resolve(),
    pending = 0,
    failure = null;
  let generation = 0;
  const countListeners = new Set();
  const cartCount = () => (failure || !owner ? null : items.size);
  const notifyCount = () => {
    for (const listener of countListeners) listener(cartCount());
  };
  scope.onDispose(() => countListeners.clear());
  async function request(path, method = "GET", body) {
    const response = await scope.fetch(path, {
      method,
      cache: "no-store",
      credentials: "same-origin",
      ...(body
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
      signal: AbortSignal.timeout(20000),
    });
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(
        data.error || "Your cart could not be saved. Please try again.",
      );
      error.status = response.status;
      error.code = data.code;
      throw error;
    }
    return data;
  }
  function accept(data) {
    if (scope.disposed) return;
    const nextItems = new Map(
      data.items.map((item) => [
        item.id,
        validateInvitation(structuredClone(item), validateDocument),
      ]),
    );
    if (workingOwner !== data.userId) {
      workingCopies.clear();
      workingOwner = data.userId;
    }
    owner = data.userId;
    items = nextItems;
    revision = data.revision;
    products = data.products || [];
    failure = null;
    notifyCount();
  }
  async function refresh() {
    if (reading) return reading;
    const started = generation;
    reading = request("/api/cart/")
      .then((data) => {
        if (started === generation) accept(data);
      })
      .catch((error) => {
        if (scope.disposed || started !== generation) return;
        failure = error;
        if ([401, 403].includes(error.status)) {
          owner = null;
          items.clear();
          products = [];
          clearAccountCart();
        }
        notifyCount();
        throw error;
      })
      .finally(() => {
        reading = null;
      });
    return reading;
  }
  function mutate(id, method, body) {
    pending++;
    const operation = writeQueue
      .catch(() => {})
      .then(async () => {
        generation++;
        const data = await request(
          `/api/cart/items/${encodeURIComponent(id)}/`,
          method,
          body,
        );
        accept(data);
        return data;
      });
    writeQueue = operation;
    return operation.finally(() => {
      pending--;
    });
  }
  const ready = refresh().catch(() => {});
  scope.listen(window, "beforeunload", (event) => {
    if (!pending) return;
    event.preventDefault();
    event.returnValue = "";
  });
  scope.listen(window, "focus", () => {
    if (!pending)
      void refresh()
        .then(() => window.dispatchEvent(new CustomEvent("vizha:cart-loaded")))
        .catch(() => {});
  });
  return {
    ready,
    refresh,
    subscribeCount(listener) {
      if (scope.disposed) return () => {};
      countListeners.add(listener);
      listener(cartCount());
      return () => countListeners.delete(listener);
    },
    get products() {
      return products;
    },
    get revision() {
      return revision;
    },
    get error() {
      return failure;
    },
    get authenticated() {
      return Boolean(owner);
    },
    list() {
      if (failure) throw failure;
      return [...items.values()].map((item) => ({
        ...structuredClone(item),
        cartRevision: item.updatedAt,
      }));
    },
    item(id) {
      const item = items.get(id);
      return item
        ? { ...structuredClone(item), cartRevision: item.updatedAt }
        : null;
    },
    working(id) {
      const saved = this.item(id);
      const draft = working.working(id);
      if (!draft) return saved;
      if (!draft.cartRevision) return saved || draft;
      return saved && draft.cartRevision === saved.cartRevision ? draft : saved;
    },
    saveWorking(value) {
      working.saveWorking(value);
    },
    async add(value) {
      await ready;
      const snapshot = structuredClone(value);
      delete snapshot.cartRevision;
      delete snapshot.languageDrafts;
      const data = await mutate(value.id, "PUT", {
        item: snapshot,
        expectedUpdatedAt: value.cartRevision ?? null,
      });
      const saved = data.items.find((item) => item.id === value.id);
      if (!saved)
        throw new Error(
          "This invitation was changed on another device. Reopen your cart to check its latest state.",
        );
      value.cartRevision = saved.updatedAt;
      value.updatedAt = saved.updatedAt;
      working.saveWorking(value);
      return saved;
    },
    async remove(id) {
      const item = items.get(id);
      if (!item) return;
      await mutate(id, "DELETE", { expectedUpdatedAt: item.updatedAt });
    },
  };
}
