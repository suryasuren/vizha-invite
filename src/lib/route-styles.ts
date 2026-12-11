const resources = new Map<string, Promise<void>>();
const ready = new Set<string>();
const groups = new Map<string, Promise<void>>();
const settled = Promise.resolve();

export function pendingRouteStyles(styles: string[]) {
  if (typeof document === "undefined") return settled;
  const key = JSON.stringify(styles);
  const existing = groups.get(key);
  if (existing) return existing;
  const pending = styles.filter((href) => {
    if (ready.has(href)) return false;
    const loaded = Array.from(document.styleSheets).some(
      (sheet) => sheet.href === new URL(href, location.origin).href,
    );
    if (loaded) ready.add(href);
    return !loaded;
  });
  if (!pending.length) {
    groups.set(key, settled);
    return settled;
  }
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
