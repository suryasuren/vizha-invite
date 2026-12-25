import { fonts as fontPaths } from "./storefront-assets.json";
import { isAdminLogin } from "./login-destination.js";

const common = ["/styles.css", "/assets/storefront.css", "/assets/premium.css"];
export function initialRouteStyles(pathname: string) {
  const section = isAdminLogin(pathname) ? "login" : pathname.split("/")[1];
  if (section === "admin") return [];
  if (section === "studio")
    return [
      "/styles.css",
      "/assets/storefront.css",
      "/assets/studio.css",
      "/assets/studio-advanced.css",
      "/assets/studio-inspector.css",
      "/assets/studio-mobile.css",
    ];
  if (section === "login")
    return ["/assets/storefront.css", "/login/login.css"];
  if (section === "account") return [...common, "/account/account.css"];
  if (section === "cart") return [...common, "/assets/cart.css"];
  if (section === "e-invitations" || section === "video-invitations")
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

type FontName = keyof typeof fontPaths;
const brand: FontName[] = [
  "latin-reference-1",
  "latin-reference-2",
  "latin-reference-3",
];
const text: FontName[] = [
  "latin-font-6",
  "latin-font-7",
  "latin-font-8",
  "latin-font-9",
];
export function initialRouteFonts(pathname: string) {
  const section = isAdminLogin(pathname) ? "login" : pathname.split("/")[1];
  // The announcement and wordmark need both brand faces at first paint.
  const fonts: FontName[] =
    section === "studio" || section === "login"
      ? ["latin-font-5", "latin-font-7", "latin-font-8", "latin-reference-2"]
      : section === "account"
        ? [...text, ...brand]
        : section === "cart"
          ? ["latin-font-4", "latin-font-8", ...brand]
          : section === "e-invitations" || section === "video-invitations"
            ? ["latin-font-4", ...text, ...brand]
            : !section
              ? [
                  "latin-font-6",
                  "latin-font-8",
                  "latin-reference-2",
                  "latin-reference-3",
                ]
              : brand;
  // Keep phone preloads for navigation, body and action labels. Let small
  // captions and below-fold text request other weights through the stylesheet.
  const deferred =
    section === "e-invitations" || section === "video-invitations"
      ? ["latin-font-4", "latin-font-6", "latin-font-7", "latin-reference-1"]
      : [];
  return fonts.map((name) => ({
    href: fontPaths[name],
    desktopOnly: deferred.includes(name),
  }));
}
