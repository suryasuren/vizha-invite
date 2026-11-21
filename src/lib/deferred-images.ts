// Native lazy loading fetches several screens ahead. Artwork only needs to be
// fetched shortly before its card enters the viewport, including horizontal rails.
export function observeDeferredImages(root: HTMLElement) {
  const load = (image: HTMLImageElement) => {
    if (image.dataset.deferredSrcset)
      image.srcset = image.dataset.deferredSrcset;
    if (image.dataset.deferredSrc) image.src = image.dataset.deferredSrc;
    delete image.dataset.deferredSrcset;
    delete image.dataset.deferredSrc;
  };
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries)
        if (entry.isIntersecting) {
          load(entry.target as HTMLImageElement);
          observer.unobserve(entry.target);
        }
    },
    { rootMargin: "160px" },
  );
  const scan = () =>
    root
      .querySelectorAll<HTMLImageElement>("img[data-deferred-src]")
      .forEach((image) => observer.observe(image));
  scan();
  const mutations = new MutationObserver(scan);
  mutations.observe(root, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    mutations.disconnect();
  };
}
