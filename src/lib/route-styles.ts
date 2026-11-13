// Load route CSS without applying it to the outgoing page. Suspending before
// the route commits lets Next retain that page during a client transition.
const resources = new Map<string, Promise<void>>();
const ready = new Set<string>();
const groups = new Map<string, Promise<void>>();

export function pendingRouteStyles(styles: string[]) {
  if (typeof document === "undefined") return;
  const pending = styles.filter((href) => {
    if (ready.has(href)) return false;
    const loaded = Array.from(document.styleSheets).some(
      (sheet) => sheet.href === new URL(href, location.origin).href,
    );
    if (loaded) ready.add(href);
    return !loaded;
  });
  if (!pending.length) return;
  const key = pending.join("|");
  let group = groups.get(key);
  if (!group) {
    group = Promise.all(
      pending.map((href) => {
        let resource = resources.get(href);
        if (!resource) {
          resource = new Promise<void>((resolve) => {
            const link = document.createElement("link");
            link.rel = "stylesheet";
            link.href = href;
            link.media = "not all";
            const finish = () => {
              clearTimeout(timeout);
              link.remove();
              // A failed request must not trap navigation. The mounted surface
              // retries its stylesheet and reports a normal loading error.
              ready.add(href);
              resolve();
            };
            const timeout = window.setTimeout(finish, 15000);
            link.onload = finish;
            link.onerror = finish;
            document.head.append(link);
          });
          resources.set(href, resource);
        }
        return resource;
      }),
    ).then(() => undefined);
    groups.set(key, group);
  }
  return group;
}
