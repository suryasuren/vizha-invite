/** Page-owned FIFO capacity. A cancelled waiter never starts a network request. */
export function createRequestQueue(concurrency = 4, capacity = 128) {
  let active = 0;
  const waiting = new Set();
  function drain() {
    while (active < concurrency && waiting.size) {
      const entry = waiting.values().next().value;
      waiting.delete(entry);
      entry.signal.removeEventListener("abort", entry.cancel);
      active++;
      let released = false;
      entry.resolve(() => {
        if (released) return;
        released = true;
        active--;
        drain();
      });
    }
  }
  return function acquire(signal) {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      if (waiting.size >= capacity)
        return reject(
          Object.assign(new Error("Too many downloads. Please try again."), {
            code: "CLIENT_BUSY",
          }),
        );
      const entry = {
        resolve,
        signal,
        cancel: () => {
          waiting.delete(entry);
          reject(signal.reason);
        },
      };
      signal.addEventListener("abort", entry.cancel, { once: true });
      waiting.add(entry);
      drain();
    });
  };
}
