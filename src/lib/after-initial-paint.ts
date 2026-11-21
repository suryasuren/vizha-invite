// Non-critical startup work (page controllers, analytics) must not compete with
// the first paint of server-rendered content. On the initial document only,
// wait until the high-priority (LCP candidate) images have actually painted.
// Client-side navigations never wait, and a cap keeps interactivity bounded on
// slow networks.
let settled = false;
let pending: Promise<void> | null = null;

const nextTask = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => setTimeout(resolve, 0)),
  );

function painted(image: HTMLImageElement): Promise<void> {
  return new Promise<void>((resolve) => {
    let done = false;
    let observer: PerformanceObserver | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      observer?.disconnect();
      resolve();
    };
    // The browser reports a largest-contentful-paint entry after the frame that
    // displays the image, which is exactly the moment the main content is shown.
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
    // A smaller image is never an LCP entry; fall back to decode + painted frames.
    const fallback = () =>
      image
        .decode()
        .catch(() => undefined)
        .then(nextTask)
        .then(nextTask)
        .then(finish);
    if (image.complete) void fallback();
    else {
      image.addEventListener("load", () => void fallback(), { once: true });
      image.addEventListener("error", finish, { once: true });
    }
  });
}

export function afterInitialPaint(capMs = 2000): Promise<void> {
  if (settled || typeof document === "undefined") return Promise.resolve();
  pending ||= new Promise<void>((resolve) => {
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      setTimeout(resolve, 0);
    };
    const timer = setTimeout(finish, capMs);
    const images = Array.from(
      document.querySelectorAll<HTMLImageElement>('img[fetchpriority="high"]'),
    );
    void Promise.all(images.map(painted)).then(finish);
  });
  return pending;
}
