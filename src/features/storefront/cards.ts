import { responsiveImageAttributes } from "../../lib/responsive-image.js";
import { assetURL } from "./catalogue-client";

export type Invitation = {
  id: number;
  name: string;
  image: string;
  categories: string[];
  price?: number;
};

export const emptyCatalogueMarkup =
  '<div class="empty-state"><h3>No invitations available</h3><p>There are currently no designs in this collection.</p></div>';

export function catalogueCount(products: Invitation[], occasion = "all") {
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
  const image = responsiveImageAttributes(
    assetURL(product.image),
    600,
    900,
    "(max-width: 560px) calc(100vw - 48px), (max-width: 999px) 45vw, 280px",
    index > 0,
  );
  const amount = formatPrice(product);
  return `<article class="product-card ec-card" data-product="${product.id}"><a class="ec-art" href="/studio/?design=${product.id}" data-preview="${product.id}" aria-label="Preview ${name}"><img ${image} alt="${name}" width="600" height="${product.id === 1 ? 800 : 900}" style="aspect-ratio:${product.id === 1 ? "3/4" : "2/3"}" ${index === 0 ? 'fetchpriority="high" ' : 'loading="lazy" fetchpriority="low" '}decoding="async"></a><div class="ec-caption"><span class="ec-price">${amount}</span><a class="ec-preview" href="/studio/?design=${product.id}" data-preview="${product.id}" aria-label="Preview ${name}">Preview ${icon("arrow")}</a><button type="button" class="ec-save" data-save="${product.id}" aria-pressed="${saved}" aria-label="${saved ? "Unsave" : "Save"} ${name}">${icon("heart")}</button></div></article>`;
}

export function initialCatalogue(products: Invitation[]) {
  return [...products].sort(
    (a, b) => (b.price ?? -1) - (a.price ?? -1) || a.id - b.id,
  );
}
