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
        if (entry.isIntersecting && root.contains(entry.target)) {
          if (entry.target.hasAttribute("data-deferred-background"))
            entry.target.removeAttribute("data-deferred-background");
          else load(entry.target as HTMLImageElement);
          observer.unobserve(entry.target);
        }
    },
    { rootMargin: "160px" },
  );
  const selector = "img[data-deferred-src], [data-deferred-background]";
  root.querySelectorAll(selector).forEach((image) => observer.observe(image));
  // Text changes in a counter or editor must not walk the entire gallery.
  const visit = (node: Node, action: (element: Element) => void) => {
    if (node.nodeType !== 1) return;
    const element = node as Element;
    if (element.matches(selector)) action(element);
    element.querySelectorAll(selector).forEach(action);
  };
  const mutations = new MutationObserver((records) => {
    if (disposed) return;
    let removed = false;
    for (const record of records) {
      record.removedNodes.forEach((node) => {
        if (node.nodeType !== 1 || root.contains(node)) return;
        removed = true;
        visit(node, (image) => observer.unobserve(image));
      });
      record.addedNodes.forEach((node) => {
        if (node.nodeType === 1 && root.contains(node))
          visit(node, (image) => observer.observe(image));
      });
    }
    if (removed)
      for (const [image, finish] of pending)
        if (!root.contains(image)) finish();
  });
  mutations.observe(root, { childList: true, subtree: true });
  return () => {
    disposed = true;
    observer.disconnect();
    mutations.disconnect();
    for (const finish of pending.values()) finish();
  };
}
