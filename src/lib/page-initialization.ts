import type { BrowserScope } from "./browser-scope";

type Options = {
  scope: BrowserScope;
  load: () => Promise<{ initialize: (scope: BrowserScope) => unknown }>;
  styles: Promise<unknown>;
  onReady: () => void;
  onError: (error: unknown) => void;
  timeoutMs?: number;
};

/** Bound the complete startup, including module loading and controller work. */
export function initializePage({
  scope,
  load,
  styles,
  onReady,
  onError,
  timeoutMs = 15000,
}: Options) {
  if (scope.disposed) return;
  let settled = false;
  const finish = () => {
    settled = true;
    clearTimeout(timer);
  };
  const fail = (error: unknown) => {
    if (settled || scope.disposed) return;
    finish();
    scope.dispose();
    onError(error);
  };
  const timer = setTimeout(
    () => fail(new Error("Page initialization timed out.")),
    timeoutMs,
  );
  scope.onDispose(finish);
  void Promise.all([Promise.resolve().then(load), styles])
    .then(([module]) => {
      if (!settled && !scope.disposed) return module.initialize(scope);
    })
    .then(() => {
      if (settled || scope.disposed) return;
      finish();
      onReady();
    })
    .catch(fail);
}
