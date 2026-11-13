type Tone = "error" | "info";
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
export function notify(message: string, tone: Tone = "error", key = "app") {
  if (typeof document === "undefined" || !message) return;
  dismissNotification();
  const owner = [
    ...document.querySelectorAll<HTMLDialogElement>("dialog:modal"),
  ].at(-1);
  const element = document.createElement("div");
  element.className = "app-notification";
  element.dataset.tone = tone;
  element.setAttribute("popover", "manual");
  element.innerHTML =
    '<svg class="app-notification-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16h.01"/></svg><p class="app-notification-message"></p><button type="button" class="app-notification-close" aria-label="Dismiss notification"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>';
  const text = element.querySelector("p")!;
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
  // All toasts expire after five seconds; field errors remain until corrected.
  const timer = setTimeout(close, 5000);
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
