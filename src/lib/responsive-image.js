import { getImageProps } from "next/image.js";

const escapeAttribute = (value) =>
  String(value).replace(
    /[&"<>]/g,
    (character) =>
      ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[character],
  );

const catalogueImageOrigin = "https://assets.vizhainvites.com";

export function responsiveImageProps(source, width, height, sizes) {
  const stored = /^\/assets\/catalogue\/([a-f0-9]{64})\.webp$/.exec(source);
  if (stored && Math.min(width, height) > 24)
    return getImageProps({
      src: `${catalogueImageOrigin}/catalogue/preview-v1/${stored[1]}/1800.webp`,
      alt: "",
      width: Math.max(1, Math.round(width)),
      height: Math.max(1, Math.round(height)),
      sizes,
    }).props;
  const props =
    Math.min(width, height) > 24 &&
    (/^\/assets\/[a-zA-Z0-9/_.-]+\.(webp|png|jpe?g)$/.test(source) ||
      /^https:\/\/[a-z]{20}\.supabase\.co\/storage\/v1\/object\/public\/catalogue-assets-public\/products\/[A-Z0-9-]+\/[a-f0-9]{64}\.webp$/.test(
        source,
      ))
      ? getImageProps({
          src: source,
          alt: "",
          width: Math.max(1, Math.round(width)),
          height: Math.max(1, Math.round(height)),
          sizes,
        }).props
      : { src: source, srcSet: undefined, sizes: undefined };
  return props;
}
export function responsiveImageAttributes(
  source,
  width,
  height,
  sizes,
  deferred = false,
) {
  const props = responsiveImageProps(source, width, height, sizes);
  const placeholder = deferred
    ? `src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22${width}%22 height=%22${height}%22/%3E" `
    : "";
  return (
    placeholder +
    Object.entries({
      src: props.src,
      srcset: props.srcSet,
      sizes: props.sizes,
    })
      .filter(([, value]) => value !== undefined)
      .map(
        ([key, value]) =>
          `${deferred && key !== "sizes" ? "data-deferred-" + key : key}="${escapeAttribute(value)}"`,
      )
      .join(" ")
  );
}
