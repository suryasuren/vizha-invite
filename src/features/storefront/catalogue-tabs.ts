import type { BrowserScope } from "@/lib/browser-scope";

type IndicatorOptions = {
  container: string;
  tab: string;
  active: string;
  className: string;
  group: string;
};

/**
 * A pill that slides to the active tab. The controller owns selection; this
 * only follows its active tab visually. Shared by every tab row so they all
 * move the same way.
 */
export function initializeTabIndicator(
  scope: BrowserScope,
  {
    container,
    tab,
    active: activeSelector,
    className,
    group,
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
    // A resize (e.g. the selected label turning bold) only re-measures; it must
    // not cancel a slide that is already in progress.
    if (animate) scope.motion.cancel(group);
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
        group,
      );
    positioned = true;
  };

  // Keep the pill aligned when responsive sizing, labels or fonts change.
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

export function initializeCatalogueTabs(scope: BrowserScope) {
  return initializeTabIndicator(scope, {
    container: ".filter-tabs",
    tab: '[role="tab"]',
    active: '[role="tab"][aria-selected="true"]',
    className: "ec-tab-indicator",
    group: "catalogue-tabs",
  });
}

/** Home page "Featured designs" occasion tabs. */
export function initializeFeaturedTabs(scope: BrowserScope) {
  return initializeTabIndicator(scope, {
    container: ".fs-tabs",
    tab: "[data-home-occasion]",
    active: '[data-home-occasion][aria-pressed="true"]',
    className: "fs-tab-indicator",
    group: "featured-tabs",
  });
}
