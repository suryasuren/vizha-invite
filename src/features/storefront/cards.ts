import catalogue from "../../../public/assets/catalogue.json";

export type Invitation = {
  id: number;
  name: string;
  image: string;
  categories: string[];
  price?: number;
};
const products: Invitation[] = catalogue.products;
export const emptyCatalogueMarkup =
  '<div class="empty-state"><h3>No invitations available</h3><p>There are currently no designs in this collection.</p></div>';

export function catalogueCount(occasion = "all") {
  const celebrations = [
    "birthday",
    "ear-piercing",
    "housewarming",
    "naming",
    "baby-shower",
    "manjal-neerattu-vizha",
  ];
  return products.filter(
    (product) =>
      occasion === "all" ||
      (occasion === "celebrations"
        ? product.categories.some((category) => celebrations.includes(category))
        : product.categories.includes(occasion)),
  ).length;
}
const price = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ]!,
  );
const icon = (name: string) =>
  `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;

export function formatPrice(product: { price?: number }) {
  return typeof product.price === "number" &&
    Number.isFinite(product.price) &&
    product.price >= 0
    ? price.format(product.price).replace(/\.00$/, "")
    : "Coming soon";
}

export function catalogueCardMarkup(
  product: Invitation,
  index: number,
  saved = false,
) {
  const name = escape(product.name);
  const image = escape("/" + product.image.replace(/^\//, ""));
  const amount = formatPrice(product);
  return `<article class="product-card ec-card" data-product="${product.id}"><a class="ec-art" href="/studio/?design=${product.id}" data-preview="${product.id}" aria-label="Preview ${name}"><img src="${image}" alt="${name}" width="600" height="900" ${index === 0 ? 'fetchpriority="high" ' : index < 5 ? "" : 'loading="lazy" '}decoding="async"></a><div class="ec-caption"><span class="ec-price">${amount}</span><a class="ec-preview" href="/studio/?design=${product.id}" data-preview="${product.id}" aria-label="Preview ${name}">Preview ${icon("arrow")}</a><button type="button" class="ec-save" data-save="${product.id}" aria-pressed="${saved}" aria-label="${saved ? "Unsave" : "Save"} ${name}">${icon("heart")}</button></div></article>`;
}

export function initialCatalogue() {
  const recommended = [
    ...new Set([
      1101,
      1105,
      1107,
      1201,
      ...catalogue.homeFeaturedIds,
      ...catalogue.featuredIds,
      ...products.map((product) => product.id),
    ]),
  ];
  const rank = new Map(recommended.map((id, index) => [id, index]));
  return [...products].sort(
    (a, b) =>
      (b.price ?? -1) - (a.price ?? -1) || rank.get(a.id)! - rank.get(b.id)!,
  );
}
