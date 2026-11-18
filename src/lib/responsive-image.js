import { getImageProps } from "next/image.js";

const escapeAttribute = (value) =>
  String(value).replace(
    /[&"<>]/g,
    (character) =>
      ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[character],
  );

// Presentation only: saved documents and full-resolution export sources stay intact.
export function responsiveImageAttributes(source, width, height, sizes) {
  // Tiny rules already cost only a few bytes. Re-encoding them can also produce
  // extreme aspect ratios that browsers cannot decode reliably.
  const props =
    Math.min(width, height) > 24 &&
    /^\/assets\/[a-zA-Z0-9/_.-]+\.(webp|png|jpe?g)$/.test(source)
      ? getImageProps({
          src: source,
          alt: "",
          width: Math.max(1, Math.round(width)),
          height: Math.max(1, Math.round(height)),
          sizes,
        }).props
      : { src: source };
  return Object.entries({
    src: props.src,
    srcset: props.srcSet,
    sizes: props.sizes,
  })
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}="${escapeAttribute(value)}"`)
    .join(" ");
}
