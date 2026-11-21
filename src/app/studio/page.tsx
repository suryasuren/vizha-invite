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
  // Multi-page templates keep their layers per page; the instant preview draws
  // the first visible, non-QR image layer of the first page.
  const template = catalogue?.products[0]?.templateDocument as
    | {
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
    const image = responsiveImageProps(
      String(firstArtwork.src),
      Number(firstArtwork.w),
      Number(firstArtwork.h),
      "(max-width: 999px) calc(100vw - 64px), 420px",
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
