const common = ["/styles.css", "/assets/storefront.css", "/assets/premium.css"];
export function initialRouteStyles(pathname: string) {
  const section = pathname.split("/")[1];
  if (section === "admin") return [];
  if (section === "studio")
    return [
      "/styles.css",
      "/assets/storefront.css",
      "/assets/studio.css",
      "/assets/studio-advanced.css",
      "/assets/studio-inspector.css",
    ];
  if (section === "login")
    return ["/assets/storefront.css", "/login/login.css"];
  if (section === "account") return ["/account/account.css"];
  if (section === "cart") return [...common, "/assets/cart.css"];
  if (section === "e-invitations")
    return [...common, "/assets/catalogue-gallery.css"];
  if (!section)
    return [
      ...common,
      "/assets/featured-rail.css",
      "/assets/how-it-works.css",
      "/assets/hero-invitation-formats.css",
    ];
  return [
    ...common,
    "/assets/featured-rail.css",
    "/assets/how-it-works.css",
    "/assets/info-pages.css",
  ];
}

// Latin font files every first render of a route paints with (measured at
// mobile and desktop widths). Preloading them lets the fonts download alongside
// the stylesheet instead of after it. Keep in sync with fonts.css usage.
const brand = ["latin-reference-1", "latin-reference-2", "latin-reference-3"];
const text = ["latin-font-6", "latin-font-7", "latin-font-8", "latin-font-9"];
export function initialRouteFonts(pathname: string) {
  const section = pathname.split("/")[1];
  const fonts =
    section === "studio"
      ? ["latin-font-5", "latin-font-7", "latin-font-8", "latin-reference-2"]
      : section === "login"
        ? ["latin-font-5", ...text]
        : section === "account"
          ? [] // Signed-in content varies; let the stylesheet discover fonts.
          : section === "cart"
            ? ["latin-font-4", "latin-font-8", ...brand]
            : section === "e-invitations"
              ? ["latin-font-4", ...text, ...brand]
              : !section
                ? [...text, ...brand]
                : brand;
  return fonts.map((name) => `/assets/fonts/${name}.woff2`);
}
