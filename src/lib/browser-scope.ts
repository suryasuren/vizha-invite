import { ViewMotion } from "./view-motion";

type Navigate = (href: string, replace?: boolean) => void;

/** Owns the resources used by an imperative editor or page controller. */
export class BrowserScope {
  disposed = false;
  readonly motion = new ViewMotion();
  private cleanups: (() => void)[] = [];
  private exits: (() => void)[] = [];
  private navigationChecks: EventListener[] = [];
  private timers = new Set<number>();
  private intervals = new Set<number>();
  private frames = new Set<number>();
  private objectURLs = new Set<string>();
  private controller = new AbortController();
  private disposing = false;

  get signal() {
    return this.controller.signal;
  }

  constructor(
    private root: HTMLElement,
    readonly navigate: Navigate,
  ) {}

  onDispose(cleanup: () => void) {
    if (this.disposed) cleanup();
    else this.cleanups.push(cleanup);
  }

  canNavigate() {
    const event = new Event("beforeunload", { cancelable: true });
    this.navigationChecks.forEach((check) => check(event));
    return (
      !event.defaultPrevented ||
      window.confirm(
        "Your latest changes may not be saved yet. Leave this page?",
      )
    );
  }

  createObjectURL(blob: Blob) {
    const url = URL.createObjectURL(blob);
    this.objectURLs.add(url);
    return url;
  }

  revokeObjectURL(url: string) {
    URL.revokeObjectURL(url);
    this.objectURLs.delete(url);
  }

  expose(name: string, value: unknown) {
    if (this.disposed) return;
    Object.defineProperty(window, name, { value, configurable: true });
    this.onDispose(() => {
      if (Reflect.get(window, name) === value)
        Reflect.deleteProperty(window, name);
    });
  }

  querySelector = (selector: string) =>
    selector === "body" ? this.root : this.root.querySelector(selector);
  querySelectorAll = (selector: string) => this.root.querySelectorAll(selector);
  getElementById = (id: string) =>
    this.root.querySelector(`#${CSS.escape(id)}`);

  listen(
    target: EventTarget | null | undefined,
    type: string,
    listener: EventListener,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (this.disposed || !target) return;
    target.addEventListener(type, listener, options);
    // React can replay effects while retaining DOM nodes. Remove listeners from
    // retained controls as well as global targets before a controller remounts.
    this.cleanups.push(() =>
      target.removeEventListener(type, listener, options),
    );
    if (target === window && type === "pagehide")
      this.exits.push(() => listener(new Event("pagehide")));
    if (target === window && type === "beforeunload")
      this.navigationChecks.push(listener);
  }

  observe<T extends { disconnect(): void }>(
    Constructor: new (...args: never[]) => T,
    ...args: never[]
  ): T {
    const observer = new Constructor(...args);
    this.onDispose(() => observer.disconnect());
    return observer;
  }

  appendBody(...nodes: HTMLElement[]) {
    if (this.disposed) return;
    this.root.append(...nodes);
    this.cleanups.push(() => nodes.forEach((node) => node.remove()));
  }

  setTimeout = (callback: () => void, delay?: number) => {
    if (this.disposed) return 0;
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      if (!this.disposed) callback();
    }, delay);
    this.timers.add(id);
    return id;
  };
  clearTimeout = (id?: number) => {
    window.clearTimeout(id);
    if (id !== undefined) this.timers.delete(id);
  };
  setInterval = (callback: () => void, delay?: number) => {
    if (this.disposed) return 0;
    const id = window.setInterval(callback, delay);
    this.intervals.add(id);
    return id;
  };
  clearInterval = (id?: number) => {
    window.clearInterval(id);
    if (id !== undefined) this.intervals.delete(id);
  };
  requestAnimationFrame = (callback: FrameRequestCallback) => {
    if (this.disposed) return 0;
    const id = window.requestAnimationFrame((time) => {
      this.frames.delete(id);
      if (!this.disposed) callback(time);
    });
    this.frames.add(id);
    return id;
  };
  cancelAnimationFrame = (id: number) => {
    window.cancelAnimationFrame(id);
    this.frames.delete(id);
  };
  queueMicrotask = (callback: () => void) =>
    window.queueMicrotask(() => {
      if (!this.disposed) callback();
    });

  fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    // Native signal composition avoids retaining one event listener per request
    // for the entire page lifetime, while also cancelling response-body reads.
    const signal = init.signal
      ? AbortSignal.any([this.controller.signal, init.signal])
      : this.controller.signal;
    // Retain the composed signal until headers settle. Without this reference,
    // WebKit can lose cancellation when JavaScript no longer retains this signal.
    const response = await window.fetch(input, { ...init, signal });
    if (signal.aborted) {
      void response.body?.cancel().catch(() => {});
      signal.throwIfAborted();
    }
    return response;
  };

  dispose() {
    if (this.disposed || this.disposing) return;
    this.disposing = true;
    let failures = 0;
    const release = (cleanup: () => void) => {
      try {
        cleanup();
      } catch {
        failures++;
      }
    };
    // Flush drafts while still active, but a failing exit must not retain the page.
    this.exits.forEach(release);
    this.disposed = true;
    release(() => this.motion.dispose());
    release(() => this.controller.abort());
    this.cleanups.reverse().forEach(release);
    this.timers.forEach((id) => release(() => window.clearTimeout(id)));
    this.intervals.forEach((id) => release(() => window.clearInterval(id)));
    this.frames.forEach((id) => release(() => window.cancelAnimationFrame(id)));
    this.objectURLs.forEach((url) => release(() => URL.revokeObjectURL(url)));
    this.timers.clear();
    this.intervals.clear();
    this.frames.clear();
    this.objectURLs.clear();
    this.cleanups = [];
    this.exits = [];
    this.navigationChecks = [];
    if (failures) console.error("Page cleanup failed", { callbacks: failures });
  }
}
