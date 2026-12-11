type Tone = "error" | "info" | "success";
type Options = {
  action?: { label: string; run: () => void };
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
  const glyph =
    tone === "info"
      ? "M12 11v5.5M12 7.5h.01"
      : tone === "success"
        ? "m8.2 12.3 2.6 2.6 5-5.4"
        : "M12 7.5v5M12 16h.01";
  const lifetime = duration ?? 5000;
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
  (owner || document.body).append(element);
  element.showPopover?.();
  const frame = requestAnimationFrame(() => {
    text.textContent = message;
  });
  const previousFocus = document.activeElement as HTMLElement | null;
  const events = new AbortController();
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
  let timer: ReturnType<typeof setTimeout> | undefined;
  let remaining = lifetime;
  let startedAt = 0;
  const leave = () => {
    element.dataset.leaving = "";
    timer = setTimeout(close, 180);
  };
  const resume = () => {
    if (timer !== undefined || "leaving" in element.dataset) return;
    startedAt = Date.now();
    timer = setTimeout(leave, remaining);
  };
  const pause = () => {
    if (timer === undefined || "leaving" in element.dataset) return;
    clearTimeout(timer);
    timer = undefined;
    remaining = Math.max(1500, remaining - (Date.now() - startedAt));
  };
  const hold = () =>
    element.matches(":hover") || element.contains(document.activeElement);
  element.addEventListener("pointerenter", pause, { signal: events.signal });
  element.addEventListener("focusin", pause, { signal: events.signal });
  element.addEventListener("pointerleave", () => hold() || resume(), {
    signal: events.signal,
  });
  element.addEventListener(
    "focusout",
    () => requestAnimationFrame(() => hold() || resume()),
    { signal: events.signal },
  );
  resume();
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
