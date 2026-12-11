export function observeDeferredImages(root: HTMLElement) {
  let disposed = false;
  const pending = new Map<HTMLImageElement, () => void>();
  const load = (image: HTMLImageElement) => {
    if (!image.dataset.deferredSrc || pending.has(image)) return;
    image.setAttribute("data-image-loading", "");
    const finish = () => {
      clearTimeout(deadline);
      image.removeEventListener("load", finish);
      image.removeEventListener("error", finish);
      image.removeAttribute("data-image-loading");
      pending.delete(image);
    };
    const deadline = setTimeout(finish, 15000);
    pending.set(image, finish);
    image.addEventListener("load", finish, { once: true });
    image.addEventListener("error", finish, { once: true });
    if (image.dataset.deferredSrcset)
      image.srcset = image.dataset.deferredSrcset;
    if (image.dataset.deferredSrc) image.src = image.dataset.deferredSrc;
    delete image.dataset.deferredSrcset;
    delete image.dataset.deferredSrc;
    if (image.complete) finish();
  };
  const observer = new IntersectionObserver(
    (entries) => {
      if (disposed) return;
      for (const entry of entries)
        if (entry.isIntersecting) {
          if (entry.target.hasAttribute("data-deferred-background"))
            entry.target.removeAttribute("data-deferred-background");
          else load(entry.target as HTMLImageElement);
          observer.unobserve(entry.target);
        }
    },
    { rootMargin: "160px" },
  );
  const scan = () => {
    if (disposed) return;
    root
      .querySelectorAll<HTMLElement>(
        "img[data-deferred-src], [data-deferred-background]",
      )
      .forEach((image) => observer.observe(image));
    for (const [image, finish] of pending) if (!root.contains(image)) finish();
  };
  scan();
  const mutations = new MutationObserver(scan);
  mutations.observe(root, { childList: true, subtree: true });
  return () => {
    disposed = true;
    observer.disconnect();
    mutations.disconnect();
    for (const finish of pending.values()) finish();
  };
}
