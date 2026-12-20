import { heroes, widths } from "@/lib/storefront-assets.json";

export const heroSlideCookie = "vizha_next_hero";

// Match the visible artwork height, accounting for the padding in each image.
export const slides = [
  ["mandap", "Wedding mandap on a phone", "peach", 1, "for your wedding."],
  [
    "first-birthday",
    "Family celebrating a first birthday on a pop-up invitation",
    "coral",
    0.846,
    "for their first birthday.",
  ],
  [
    "bharatanatyam",
    "Bharatanatyam dancer on a lotus invitation",
    "coral",
    0.86,
    "for their stage debut.",
  ],
  [
    "oonjal",
    "Couple on a flower-decorated oonjal",
    "coral",
    0.91,
    "for your engagement.",
  ],
  [
    "housewarming",
    "Housewarming invitation",
    "peach",
    0.87,
    "for your new home.",
  ],
  [
    "peacock-fan",
    "Peacock invitation fan",
    "peach",
    0.89,
    "for every celebration.",
  ],
  ["cradle", "Moonlit baby shower", "peach", 0.95, "for your little miracle."],
  ["procession", "Wedding procession", "blush", 0.9, "for your big day."],
] as const;

// Match the art slot in hero-invitation-formats.css for both preload and picture.
export const heroSizes = [
  "(min-width: 610px) and (max-width: 960px) and (max-height: 500px) 40vw",
  "(max-width: 640px) and (max-height: 700px) min(100vw, 40dvh)",
  "(max-width: 560px) 100vw",
  "(max-width: 840px) 420px",
  "(max-width: 1920px) 50vw",
  "960px",
].join(", ");

export function heroSourceSet(id: (typeof slides)[number][0]) {
  return widths
    .map((width) => `${heroes[id]}-${width}.avif ${width}w`)
    .join(", ");
}
