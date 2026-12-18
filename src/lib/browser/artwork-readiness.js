// One active decode per preview surface. Image.decode cannot be aborted, so
// release the waiter on replacement, dismissal or timeout and ignore late work.
export function artworkReadiness(scope, timeoutMs = 15000) {
  let cancel;
  const reset = () => cancel?.();
  scope.onDispose(reset);
  return {
    reset,
    wait(resources) {
      reset();
      return new Promise((resolve, reject) => {
        const finish = (error) => {
          if (cancel !== stop) return;
          clearTimeout(timer);
          cancel = undefined;
          if (error) reject(error);
          else resolve();
        };
        const stop = () =>
          finish(new DOMException("Preview closed", "AbortError"));
        cancel = stop;
        const timer = setTimeout(
          () => finish(new DOMException("Artwork timed out", "TimeoutError")),
          timeoutMs,
        );
        Promise.all(resources).then(() => finish(), finish);
      });
    },
  };
}
