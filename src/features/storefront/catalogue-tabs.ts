import type { BrowserScope } from "@/lib/browser-scope";

/** The controller owns selection; this only follows its active tab visually. */
export function initializeCatalogueTabs(scope: BrowserScope) {
  const tabs = scope.querySelector(".filter-tabs") as HTMLElement | null;
  if (!tabs) return () => {};

  const indicator = document.createElement("span");
  indicator.className = "ec-tab-indicator";
  indicator.setAttribute("aria-hidden", "true");
  tabs.prepend(indicator);
  let positioned = false;

  const update = (animate = true) => {
    if (scope.disposed) return;
    const active = tabs.querySelector<HTMLElement>(
      '[role="tab"][aria-selected="true"]',
    );
    if (!active) return;
    const previous = indicator.getBoundingClientRect();
    scope.motion.cancel("catalogue-tabs");
    const bounds = tabs.getBoundingClientRect();
    const target = active.getBoundingClientRect();
    Object.assign(indicator.style, {
      left: `${target.left - bounds.left + tabs.scrollLeft}px`,
      top: `${target.top - bounds.top + tabs.scrollTop}px`,
      width: `${target.width}px`,
      height: `${target.height}px`,
    });
    tabs.classList.add("has-tab-indicator");
    const moved = (["left", "top", "width", "height"] as const).some(
      (key) => Math.abs(previous[key] - target[key]) > 0.5,
    );
    if (positioned && animate && moved && target.width && target.height)
      scope.motion.move(
        indicator,
        `translate(${previous.left - target.left}px, ${previous.top - target.top}px) scale(${previous.width / target.width}, ${previous.height / target.height})`,
        "catalogue-tabs",
      );
    positioned = true;
  };

  // Keep the pill aligned when responsive sizing, labels or fonts change.
  const observer = new ResizeObserver(() => update(false));
  observer.observe(tabs);
  tabs.querySelectorAll('[role="tab"]').forEach((tab) => observer.observe(tab));
  scope.onDispose(() => {
    observer.disconnect();
    indicator.remove();
    tabs.classList.remove("has-tab-indicator");
  });
  void document.fonts.ready.then(() => update(false));
  update(false);
  return update;
}
