import { preload } from "react-dom";
import type { Metadata, Viewport } from "next";
import { responsiveImageProps } from "@/lib/responsive-image.js";
import { StudioSurface } from "@/features/studio/StudioSurface";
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
  const template = catalogue?.products[0]?.templateDocument as
    | {
        width?: number;
        height?: number;
        layers?: Record<string, unknown>[];
        pages?: { layers?: Record<string, unknown>[] }[];
      }
    | null
    | undefined;
  const layers = template?.layers ?? template?.pages?.[0]?.layers;
  const firstImage =
    !params.edit && !params.project && Array.isArray(layers)
      ? layers.find(
          (layer) => layer.type === "image" && !layer.qr && !layer.hidden,
        )
      : undefined;
  const firstArtwork =
    typeof firstImage?.src === "string" && /assets\//.test(firstImage.src)
      ? firstImage
      : undefined;
  if (firstArtwork) {
    // A background can extend past the trimmed invitation. Match its fitted
    // width so the browser can reuse the preload when the canvas mounts.
    const layerWidth =
      Number(firstArtwork.w) * Number(firstArtwork.cropZoom || 1);
    const ratioX = layerWidth / Number(template?.width);
    const ratioY = layerWidth / Number(template?.height);
    const sizes = ["(max-width: 999px) calc(100vw - 64px)", "420px"];
    if ([ratioX, ratioY].every((n) => Number.isFinite(n) && n > 0)) {
      // Workspace insets, canvas border, stage padding and the visible controls.
      const fitted = (reserved: number) =>
        `min((100vw - 42px) * ${ratioX}, (100dvh - ${reserved}px) * ${ratioY})`;
      sizes.unshift(
        `(min-width: 610px) and (max-width: 960px) and (max-height: 500px) ${fitted(178)}`,
        `(max-width: 800px) ${fitted(248)}`,
      );
    }
    const image = responsiveImageProps(
      String(firstArtwork.src),
      Number(firstArtwork.w),
      Number(firstArtwork.h),
      sizes.join(", "),
    );
    preload(image.src, {
      as: "image",
      imageSrcSet: image.srcSet,
      imageSizes: image.sizes,
      fetchPriority: "high",
    });
  }
  return (
    <StudioSurface>
      <StudioView />
      {catalogue && <CatalogueSnapshot data={catalogue} />}
    </StudioSurface>
  );
}

export const viewport: Viewport = { themeColor: "#f6f1ed" };
