type Tone = "error" | "info" | "success";
type Options = {
  /** One follow-up action, e.g. "View cart". Selecting it closes the toast. */
  action?: { label: string; run: () => void };
  /** Milliseconds before the toast closes itself. */
  duration?: number;
};
let current: {
  element: HTMLDivElement;
  dispose: () => void;
  key: string;
} | null = null;

export function dismissNotification(key?: string) {
  if (!current || (key && current.key !== key)) return;
  current.dispose();
  current = null;
}

/** One shared, accessible notification, including above native modal dialogs. */
export function notify(
  message: string,
  tone: Tone = "error",
  key = "app",
  { action, duration }: Options = {},
) {
  if (typeof document === "undefined" || !message) return;
  dismissNotification();
  const owner = [
    ...document.querySelectorAll<HTMLDialogElement>("dialog:modal"),
  ].at(-1);
  const element = document.createElement("div");
  element.className = "app-notification";
  element.dataset.tone = tone;
  element.setAttribute("popover", "manual");
  // Errors show an exclamation badge; informational messages show an "i" badge.
  // Successes show a check mark.
  const glyph =
    tone === "info"
      ? "M12 11v5.5M12 7.5h.01"
      : tone === "success"
        ? "m8.2 12.3 2.6 2.6 5-5.4"
        : "M12 7.5v5M12 16h.01";
  // Information toasts close after three seconds; others stay for five so
  // they can be read and acted on. Field errors remain until corrected.
  const lifetime = duration ?? (tone === "info" ? 3000 : 5000);
  element.style.setProperty("--notification-duration", `${lifetime}ms`);
  element.innerHTML = `<svg class="app-notification-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="${glyph}"/></svg><p class="app-notification-message"></p><button type="button" class="app-notification-close" aria-label="Dismiss notification"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`;
  const text = element.querySelector("p")!;
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "app-notification-action";
    button.textContent = action.label;
    text.after(button);
  }
  text.setAttribute("role", tone === "error" ? "alert" : "status");
  text.setAttribute("aria-atomic", "true");
  // A child of the active dialog stays interactive and available to assistive technology.
  (owner || document.body).append(element);
  element.showPopover?.();
  const frame = requestAnimationFrame(() => {
    text.textContent = message;
  });
  const previousFocus = document.activeElement as HTMLElement | null;
  const events = new AbortController();
  // Toasts can sit outside their owning dialog's bounds. Keep their gestures
  // out of delegated dialog/backdrop handlers, even when dismissal removes DOM.
  for (const type of [
    "pointerdown",
    "pointerup",
    "mousedown",
    "mouseup",
    "click",
  ])
    element.addEventListener(type, (event) => event.stopPropagation(), {
      signal: events.signal,
    });
  const close = () => dismissNotification(key);
  element.querySelector(".app-notification-action")?.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      close();
      action?.run();
    },
    { signal: events.signal },
  );
  element.querySelector("button")!.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      const focused = element.contains(document.activeElement);
      close();
      if (focused && previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    },
    { signal: events.signal },
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      const activeModal = [...document.querySelectorAll("dialog:modal")].at(-1);
      if (activeModal !== owner) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const focused = element.contains(document.activeElement);
      close();
      if (focused && previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    },
    { capture: true, signal: events.signal },
  );
  owner?.addEventListener("close", close, { signal: events.signal });
  const timer = setTimeout(close, lifetime);
  current = {
    element,
    key,
    dispose() {
      events.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      element.remove();
    },
  };
}

export function notifyValidation(
  errors: Record<string, string>,
  key = "validation",
) {
  const messages = Object.values(errors).filter(Boolean);
  if (!messages.length) return dismissNotification(key);
  notify(
    messages.length === 1
      ? messages[0]
      : "Please check the highlighted fields and try again.",
    "error",
    key,
  );
}
