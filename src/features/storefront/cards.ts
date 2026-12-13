import { responsiveImageAttributes } from "../../lib/responsive-image.js";
import { assetURL } from "./catalogue-client";

export type Invitation = {
  id: number;
  name: string;
  image: string;
  /** Card artwork per invitation language, for designs offering several. */
  images?: Partial<Record<string, string>>;
  categories: string[];
  price?: number;
};

/** The design's artwork in the visitor's website language, when it has it. */
export function localizedImage(
  product: Pick<Invitation, "image" | "images">,
  language?: string,
) {
  return (language && product.images?.[language]) || product.image;
}

export const emptyCatalogueMarkup =
  '<div class="empty-state"><h3>No invitations available</h3><p>There are currently no designs in this collection.</p></div>';

const celebrations = [
  "birthday",
  "ear-piercing",
  "housewarming",
  "naming",
  "baby-shower",
  "manjal-neerattu-vizha",
];
export function inOccasion(product: Invitation, occasion = "all") {
  return (
    occasion === "all" ||
    (occasion === "celebrations"
      ? product.categories.some((category) => celebrations.includes(category))
      : product.categories.includes(occasion))
  );
}
export function catalogueCount(products: Invitation[], occasion = "all") {
  return products.filter((product) => inOccasion(product, occasion)).length;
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
  language?: string,
) {
  const name = escape(product.name);
  const image = responsiveImageAttributes(
    assetURL(localizedImage(product, language)),
    600,
    900,
    "(max-width: 560px) calc(100vw - 48px), (max-width: 999px) 45vw, 280px",
    index > 0,
  );
  return `<article class="product-card ec-card" data-product="${product.id}"><a class="ec-art" href="/studio/?design=${product.id}" data-preview="${product.id}" aria-label="Preview ${name}"><img ${image} alt="${name}" width="600" height="${product.id === 1 ? 800 : 900}" style="aspect-ratio:${product.id === 1 ? "3/4" : "2/3"}" ${index === 0 ? 'fetchpriority="high" ' : 'loading="lazy" fetchpriority="low" '}decoding="async"></a></article>`;
}
