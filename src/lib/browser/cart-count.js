export function initializeCartCount(scope, cart) {
  const links = [...scope.querySelectorAll("[data-cart-link]")];
  if (!links.length) return;
  const unsubscribe = cart.subscribeCount((count) => {
    if (scope.disposed) return;
    for (const link of links) {
      const badge = link.querySelector("[data-cart-count]");
      if (!badge) continue;
      badge.textContent = count > 99 ? "99+" : String(count ?? 0);
      badge.hidden = !(count > 0);
      if (count === null) link.removeAttribute("aria-description");
      else
        link.setAttribute(
          "aria-description",
          `${count} ${count === 1 ? "item" : "items"} in your cart`,
        );
    }
  });
  scope.onDispose(unsubscribe);
}
