import type { BrowserScope } from "@/lib/browser-scope";

type IndicatorOptions = {
  container: string;
  tab: string;
  active: string;
  className: string;
  group: string;
  timing?: { duration: number; easing: string };
};

export function initializeTabIndicator(
  scope: BrowserScope,
  {
    container,
    tab,
    active: activeSelector,
    className,
    group,
    timing,
  }: IndicatorOptions,
) {
  const tabs = scope.querySelector(container) as HTMLElement | null;
  if (!tabs) return () => {};

  const indicator = document.createElement("span");
  indicator.className = className;
  indicator.setAttribute("aria-hidden", "true");
  tabs.prepend(indicator);
  let positioned = false;

  const update = (animate = true) => {
    if (scope.disposed) return;
    const active = tabs.querySelector<HTMLElement>(activeSelector);
    if (!active) return;
    const previous = indicator.getBoundingClientRect();
    if (animate) scope.motion.cancel(group);
    // When the tab row scrolls sideways, keep the active tab in view.
    const visible = tabs.getBoundingClientRect();
    if (!visible.width || !visible.height) {
      positioned = false;
      return;
    }
    const chosen = active.getBoundingClientRect();
    if (chosen.left < visible.left)
      tabs.scrollLeft += chosen.left - visible.left - 16;
    else if (chosen.right > visible.right)
      tabs.scrollLeft += chosen.right - visible.right + 16;
    const bounds = tabs.getBoundingClientRect();
    const target = active.getBoundingClientRect();
    Object.assign(indicator.style, {
      left: `${target.left - bounds.left - tabs.clientLeft + tabs.scrollLeft}px`,
      top: `${target.top - bounds.top - tabs.clientTop + tabs.scrollTop}px`,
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
        group,
        timing,
      );
    positioned = true;
  };

  const observer = new ResizeObserver(() => update(false));
  observer.observe(tabs);
  tabs.querySelectorAll(tab).forEach((element) => observer.observe(element));
  scope.onDispose(() => {
    observer.disconnect();
    indicator.remove();
    tabs.classList.remove("has-tab-indicator");
  });
  void document.fonts.ready.then(() => update(false));
  update(false);
  return update;
}
