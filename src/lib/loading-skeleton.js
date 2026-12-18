const bar = (width = "100%") =>
  `<span class="vz-skeleton-block" style="width:${width}">&nbsp;</span>`;
const savedCard = `<article class="saved-design" aria-hidden="true"><div class="saved-art vz-skeleton-block"></div><div class="saved-info"><h3>${bar("80%")}</h3><small>${bar("65%")}</small></div><div class="saved-actions"><span class="vz-skeleton-block vz-skeleton-action"></span><span class="vz-skeleton-block vz-skeleton-heart"></span></div></article>`;
const orderCard = `<article class="account-order-card" aria-hidden="true">
  <div class="account-order-body">
    <span class="order-art vz-skeleton-block"></span>
    <span class="account-order-description"><strong>${bar("75%")}</strong><span>${bar("60%")}</span></span>
    <span class="order-status vz-skeleton-block"></span>
    <span class="order-amount"><strong>${bar("75px")}</strong><small>${bar("65px")}</small></span>
  </div>
  <span class="order-invoice vz-skeleton-block"></span>
</article>`;
const artworkGroup = `<section class="artwork-group" aria-hidden="true"><div class="artwork-group-heading"><h4>${bar("110px")}</h4></div><div class="artwork-grid">${Array.from({ length: 3 }, () => `<div class="artwork-tile"><div class="artwork-add"><span class="vz-skeleton-block vz-skeleton-artwork-image"></span>${bar("80%")}</div></div>`).join("")}</div></section>`;
const shapes = {
  saved: { label: "Loading your saved designs…", markup: savedCard, count: 3 },
  orders: { label: "Loading your orders…", markup: orderCard, count: 1 },
  artwork: { label: "Loading illustrations…", markup: artworkGroup, count: 2 },
};

/** @param {"saved" | "orders" | "artwork"} kind */
export function skeletonMarkup(kind, count = shapes[kind]?.count) {
  const shape = shapes[kind];
  if (!shape || !Number.isInteger(count) || count < 1 || count > 6)
    throw new Error("Invalid loading skeleton.");
  return `<div class="vz-skeleton-contents" role="status" aria-label="${shape.label}">${shape.markup.repeat(count)}<span class="vz-sr-only">${shape.label}</span></div>`;
}
