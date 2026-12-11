let settled = false;
let pending: Promise<void> | null = null;

const nextTask = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => setTimeout(resolve, 0)),
  );

function painted(image: HTMLImageElement, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve) => {
    let done = false;
    let observer: PerformanceObserver | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      observer?.disconnect();
      image.removeEventListener("load", fallback);
      image.removeEventListener("error", finish);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    if (signal.aborted) {
      finish();
      return;
    }
    signal.addEventListener("abort", finish, { once: true });
    try {
      observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          if (
            (entry as PerformanceEntry & { element?: Element }).element ===
            image
          )
            finish();
      });
      observer.observe({ type: "largest-contentful-paint", buffered: true });
    } catch {
      observer = undefined;
    }
    function fallback() {
      if (done) return;
      void image
        .decode()
        .catch(() => undefined)
        .then(nextTask)
        .then(nextTask)
        .then(finish);
    }
    if (image.complete) void fallback();
    else {
      image.addEventListener("load", fallback, { once: true });
      image.addEventListener("error", finish, { once: true });
    }
  });
}

export function afterInitialPaint(capMs = 2000): Promise<void> {
  if (settled || typeof document === "undefined") return Promise.resolve();
  pending ||= new Promise<void>((resolve) => {
    const controller = new AbortController();
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      controller.abort();
      setTimeout(resolve, 0);
    };
    const timer = setTimeout(finish, capMs);
    const images = Array.from(
      document.querySelectorAll<HTMLImageElement>('img[fetchpriority="high"]'),
    );
    void Promise.all(
      images.map((image) => painted(image, controller.signal)),
    ).then(finish);
  });
  return pending;
}
