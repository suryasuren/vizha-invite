import { requestJSON } from "../../lib/browser/http.js";
import { invitationStore, validateInvitation } from "./storage.js";
import { invalidateLocalSession } from "../../lib/browser/session-sync.js";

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
    checkoutContact = null,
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
  scope.onDispose(() => {
    countListeners.clear();
    checkoutContact = null;
  });
  async function request(path, method = "GET", body) {
    return requestJSON(
      scope,
      path,
      {
        method,
        ...(body
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {}),
      },
      {
        timeoutMs: 20000,
        message: "Your cart could not be saved. Please try again.",
      },
    );
  }

  function rejectSession(error) {
    const hadOwner = Boolean(owner);
    owner = null;
    checkoutContact = null;
    items.clear();
    products = [];
    failure = error;
    clearAccountCart();
    if (hadOwner) invalidateLocalSession();
  }
  function accept(data, session) {
    if (scope.disposed) return;
    if (
      (owner && owner !== data.userId) ||
      (session && session.user.id !== data.userId)
    ) {
      const error = new Error("Your account changed. Reload to continue.");
      error.status = 401;
      rejectSession(error);
      throw error;
    }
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
    if (session) {
      const { user, profile } = session;
      checkoutContact = profile
        ? {
            userId: user.id,
            name: profile.name,
            email: user.email,
            phone: profile.whatsapp_mobile || profile.mobile,
            country: "IN",
            state: profile.state,
          }
        : null;
    }
    items = nextItems;
    revision = data.revision;
    products = data.products || [];
    failure = null;
    notifyCount();
  }
  async function refresh() {
    if (reading) return reading;
    const started = generation;
    reading = request("/api/session/")
      .then(async (session) => {
        if (!session.user) {
          const error = new Error("Sign in to view your saved cart.");
          error.status = 401;
          error.code = "UNAUTHENTICATED";
          throw error;
        }
        const data = await request("/api/cart/");
        if (started === generation) accept(data, session);
      })
      .catch((error) => {
        if (scope.disposed || started !== generation) return;
        failure = error;
        if ([401, 403].includes(error.status)) {
          rejectSession(error);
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
        if (scope.disposed) throw new DOMException("Page closed", "AbortError");
        generation++;
        const data = await request(
          `/api/cart/items/${encodeURIComponent(id)}/`,
          method,
          body,
        );
        accept(data);
        return data;
      })
      .catch((error) => {
        if (!scope.disposed && [401, 403].includes(error.status)) {
          rejectSession(error);
          notifyCount();
        }
        throw error;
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
        .catch(() => {})
        .then(() => {
          if (!scope.disposed)
            window.dispatchEvent(new CustomEvent("vizha:cart-loaded"));
        });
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
    get userId() {
      return owner;
    },
    get checkoutContact() {
      return checkoutContact;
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
      // Capture exactly what the customer submitted, even if session
      // initialization is still in progress and typing continues.
      const snapshot = structuredClone(value);
      const expectedUpdatedAt = snapshot.cartRevision ?? null;
      delete snapshot.cartRevision;
      delete snapshot.languageDrafts;
      pending++;
      try {
        await ready;
      } finally {
        pending--;
      }
      const data = await mutate(snapshot.id, "PUT", {
        item: snapshot,
        expectedUpdatedAt,
      });
      const saved = data.items.find((item) => item.id === value.id);
      if (!saved)
        throw new Error(
          "This invitation was changed on another device. Reopen your cart to check its latest state.",
        );
      if (scope.disposed) return saved;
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
