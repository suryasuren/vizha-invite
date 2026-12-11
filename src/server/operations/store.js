import { getStore } from "../storage/blobs.js";

/** @param {{request?: typeof fetch, factory?: typeof getStore, signal?: AbortSignal}} [options] */
export function operationsStore({
  request = fetch,
  factory = getStore,
  signal,
} = {}) {
  const lifetime = signal || AbortSignal.timeout(5000);
  const client = factory({
    name: "operations-staging-v1",
    consistency: "strong",
    fetch: async (url, options) => {
      const deadline = AbortSignal.timeout(3000);
      const cancellation = AbortSignal.any([lifetime, deadline]);
      if (lifetime.aborted) return new Response(null, { status: 408 });
      try {
        return await request(url, {
          ...options,
          cache: "no-store",
          signal: cancellation,
        });
      } catch (error) {
        if (cancellation.aborted) return new Response(null, { status: 408 });
        throw error;
      }
    },
  });
  async function bounded(action) {
    if (lifetime.aborted) throw Error("Operational storage deadline exceeded.");
    let abort;
    const interrupted = new Promise((_, reject) => {
      abort = () => reject(Error("Operational storage deadline exceeded."));
      lifetime.addEventListener("abort", abort, { once: true });
      if (lifetime.aborted) abort();
    });
    try {
      return await Promise.race([Promise.resolve().then(action), interrupted]);
    } finally {
      lifetime.removeEventListener("abort", abort);
    }
  }
  return new Proxy(client, {
    get(target, key) {
      const method = Reflect.get(target, key, target);
      if (typeof method !== "function") return method;
      if (key === "list")
        return (options) => {
          if (!options?.paginate)
            return bounded(() => method.call(target, options));
          return {
            async *[Symbol.asyncIterator]() {
              const iterator = method
                .call(target, options)
                [Symbol.asyncIterator]();
              try {
                while (true) {
                  const next = await bounded(() => iterator.next());
                  if (next.done) return;
                  yield next.value;
                }
              } finally {
                void Promise.resolve(iterator.return?.()).catch(() => {});
              }
            },
          };
        };
      return (...args) => bounded(() => method.apply(target, args));
    },
  });
}
