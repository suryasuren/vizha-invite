import type { BrowserScope } from "@/lib/browser-scope";
import { initializeTabIndicator } from "@/lib/tab-indicator";

export function initializeCatalogueTabs(scope: BrowserScope) {
  return initializeTabIndicator(scope, {
    container: ".filter-tabs",
    tab: '[role="tab"]',
    active: '[role="tab"][aria-selected="true"]',
    className: "ec-tab-indicator",
    group: "catalogue-tabs",
  });
}

export function initializeFeaturedTabs(scope: BrowserScope) {
  return initializeTabIndicator(scope, {
    container: ".fs-tabs",
    tab: "[data-home-occasion]",
    active: '[data-home-occasion][aria-pressed="true"]',
    className: "fs-tab-indicator",
    group: "featured-tabs",
  });
}
