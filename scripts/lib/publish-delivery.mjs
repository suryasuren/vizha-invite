import { createHash } from "node:crypto";
import { withDeliveryArchive } from "./delivery-archive.mjs";
import { deliveryItemId } from "../../src/server/delivery/archive-config.js";

export async function publishDeliveryDownload({
  itemId,
  pages,
  siteURL,
  storage,
  signal,
}) {
  if (!deliveryItemId(itemId)) throw Error("Invalid delivery identity.");
  const site = new URL(siteURL);
  if (site.protocol !== "https:" || site.origin !== siteURL)
    throw Error("Private downloads require the configured HTTPS origin.");
  const source = createHash("sha256")
    .update(
      JSON.stringify(
        pages.map((page) => ({
          filename: page.filename,
          width: page.width,
          height: page.height,
          sha256: createHash("sha256")
            .update(Buffer.from(page.content, "base64"))
            .digest("hex"),
        })),
      ),
    )
    .digest("hex");
  return withDeliveryArchive(
    pages,
    async (archive) => {
      const stored = await storage.publish(itemId, archive, source, signal);
      return {
        url: new URL(`/downloads/invitations/${itemId}/`, site).href,
        expiresAt: stored.expiresAt,
      };
    },
    { signal },
  );
}
