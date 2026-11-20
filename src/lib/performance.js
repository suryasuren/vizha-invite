/* Local-first performance diagnostics. No personal content, query strings or storage values. */
import { onCLS, onINP, onLCP, onFCP, onTTFB } from "web-vitals";
const metrics = new Map(),
  samples = [];

const configured = document.querySelector(
  'meta[name="vizha-performance-endpoint"]',
)?.content;
let endpoint;
try {
  const url = new URL(configured, location.origin);
  if (configured && url.origin === location.origin) endpoint = url.href;
} catch {}
const context = () => ({
  route: location.pathname,
  viewport: innerWidth < 768 ? "mobile" : "desktop",
  network: navigator.connection?.effectiveType || "unknown",
});
function record(metric) {
  const value = { ...context(), ...metric };
  samples.push(value);
  if (samples.length > 100) samples.shift();
  dispatchEvent(new CustomEvent("vizha:performance", { detail: value }));
}
function vital({ name, value, rating, id, navigationType }) {
  const metric = { name, value, rating, id, navigationType };
  metrics.set(name, metric);
  record(metric);
}
for (const subscribe of [onCLS, onINP, onLCP, onFCP, onTTFB]) subscribe(vital);
let tasks = { count: 0, total: 0, max: 0 };
let observer;
try {
  observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      tasks.count++;
      tasks.total += entry.duration;
      tasks.max = Math.max(tasks.max, entry.duration);
    }
  });
  observer.observe({ type: "longtask", buffered: true });
} catch {
  /* Long Tasks is unavailable in some supported engines. */
}
function flush() {
  if (!endpoint) return;
  // Aggregates only, bounded to five vitals and one long-task summary per flush.
  const payload = JSON.stringify({
    ...context(),
    metrics: [...metrics.values()],
    longTasks: { ...tasks },
  });
  navigator.sendBeacon?.(
    endpoint,
    new Blob([payload], { type: "application/json" }),
  );
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flush();
});
addEventListener("pageshow", (event) => {
  if (event.persisted) {
    metrics.clear();
    tasks = { count: 0, total: 0, max: 0 };
  }
});
addEventListener("error", () => record({ name: "runtime-error", value: 1 }));
addEventListener("unhandledrejection", () =>
  record({ name: "unhandled-rejection", value: 1 }),
);
let frameSample;
function sampleFrames(duration = 1000) {
  if (frameSample) return frameSample;
  frameSample = new Promise((resolve) => {
    const intervals = [];
    let previous, start, frame, timer;
    const finish = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      const sorted = intervals.sort((a, b) => a - b),
        at = (p) =>
          sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ??
          null;
      const result = {
        name: "frame-sample",
        count: sorted.length,
        p50: at(0.5),
        p75: at(0.75),
        p90: at(0.9),
        p95: at(0.95),
        max: sorted.at(-1) ?? null,
      };
      record(result);
      resolve(result);
    };
    const tick = (time) => {
      if (document.hidden) {
        finish();
        return;
      }
      start ??= time;
      if (previous !== undefined) intervals.push(time - previous);
      previous = time;
      if (time - start >= Math.min(5000, Math.max(100, duration))) finish();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    timer = setTimeout(finish, 5500);
  }).finally(() => {
    frameSample = null;
  });
  return frameSample;
}
window.VizhaPerformance = {
  snapshot: () => ({
    ...context(),
    vitals: [...metrics.values()],
    longTasks: { ...tasks },
    samples: samples.slice(),
  }),
  sampleFrames,
  // Call after a user action is committed; names must describe controls, never their input values.
  measure: (name, startedAt) => {
    if (/^[a-z-]{1,40}$/.test(name) && Number.isFinite(startedAt))
      requestAnimationFrame(() =>
        record({ name, value: performance.now() - startedAt }),
      );
  },
};
