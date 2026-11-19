import type { Metadata, Viewport } from "next";
import { getImageProps } from "next/image";
import { PageSurface } from "@/components/PageSurface";
import { StudioView } from "@/features/studio/StudioView";
import { CatalogueSnapshot } from "@/features/storefront/CatalogueSnapshot";
import { storefrontCatalogue } from "@/server/commerce/catalogue";
import { readyBackend } from "@/server/runtime";
import { reportFailure } from "@/server/observability";
export const metadata: Metadata = {
  title: "Invitation studio — Vizha Invites",
  description:
    "Personalise your invitation wording, layout and pages in the Vizha Invites studio.",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const design = Number(
    Array.isArray(params.design) ? params.design[0] : params.design || "1101",
  );
  let catalogue: Awaited<ReturnType<typeof storefrontCatalogue>> | undefined;
  try {
    if (Number.isSafeInteger(design) && design > 0 && design <= 2147483647) {
      const { pool } = await readyBackend();
      catalogue = await storefrontCatalogue(pool, 1, [design]);
    }
  } catch (error) {
    reportFailure(error);
  }
  const layers = catalogue?.products[0]?.templateDocument?.layers;
  const firstArtwork =
    !params.edit && Array.isArray(layers)
      ? layers.find(
          (layer) =>
            layer.type === "image" &&
            typeof layer.src === "string" &&
            /^\/assets\/[a-zA-Z0-9/_.-]+\.(webp|png|jpe?g)$/.test(layer.src),
        )
      : undefined;
  return (
    <PageSurface
      feature="studio"
      styles={[
        "/assets/fonts.css",
        "/styles.css",
        "/assets/storefront.css",
        "/assets/studio.css",
        "/assets/studio-advanced.css",
        "/assets/studio-inspector.css",
      ]}
    >
      <StudioView />
      {firstArtwork && (
        <link
          rel="preload"
          as="image"
          imageSrcSet={
            getImageProps({
              src: String(firstArtwork.src),
              alt: "",
              width: Number(firstArtwork.w),
              height: Number(firstArtwork.h),
              sizes: "(max-width: 999px) calc(100vw - 64px), 420px",
            }).props.srcSet
          }
          imageSizes="(max-width: 999px) calc(100vw - 64px), 420px"
          fetchPriority="high"
        />
      )}
      {catalogue && <CatalogueSnapshot data={catalogue} />}
    </PageSurface>
  );
}

export const viewport: Viewport = { themeColor: "#f6f1ed" };
