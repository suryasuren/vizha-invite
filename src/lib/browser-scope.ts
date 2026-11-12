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

  constructor(
    private root: HTMLElement,
    readonly navigate: Navigate,
  ) {}

  onDispose(cleanup: () => void) {
    this.cleanups.push(cleanup);
  }

  canNavigate() {
    const event = new Event("beforeunload", { cancelable: true });
    this.navigationChecks.forEach((check) => check(event));
    return (
      !event.defaultPrevented ||
      window.confirm(
        "Your latest changes could not be saved in this browser. Leave this page?",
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
    Object.defineProperty(window, name, { value, configurable: true });
    this.onDispose(() => Reflect.deleteProperty(window, name));
  }

  querySelector = (selector: string) =>
    selector === "body" ? this.root : this.root.querySelector(selector);
  querySelectorAll = (selector: string) => this.root.querySelectorAll(selector);
  getElementById = (id: string) =>
    this.root.querySelector(`#${CSS.escape(id)}`);

  listen(
    target: EventTarget,
    type: string,
    listener: EventListener,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (this.disposed) return;
    target.addEventListener(type, listener, options);
    // Detached controls can be collected immediately; only persistent targets need explicit removal.
    if (
      !(target instanceof Node) ||
      target === document ||
      target === document.body ||
      target === document.documentElement
    ) {
      this.cleanups.push(() =>
        target.removeEventListener(type, listener, options),
      );
    }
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
    this.cleanups.push(() => observer.disconnect());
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

  fetch = (input: RequestInfo | URL, init: RequestInit = {}) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    this.controller.signal.addEventListener("abort", abort, { once: true });
    init.signal?.addEventListener("abort", abort, { once: true });
    if (this.disposed || init.signal?.aborted) controller.abort();
    return window.fetch(input, { ...init, signal: controller.signal });
  };

  dispose() {
    if (this.disposed) return;
    this.exits.forEach((exit) => exit());
    this.disposed = true;
    this.motion.dispose();
    this.controller.abort();
    this.cleanups.reverse().forEach((cleanup) => cleanup());
    this.timers.forEach((id) => window.clearTimeout(id));
    this.intervals.forEach((id) => window.clearInterval(id));
    this.frames.forEach((id) => window.cancelAnimationFrame(id));
    this.objectURLs.forEach((url) => URL.revokeObjectURL(url));
    this.objectURLs.clear();
    this.cleanups = [];
    this.exits = [];
    this.navigationChecks = [];
  }
}
