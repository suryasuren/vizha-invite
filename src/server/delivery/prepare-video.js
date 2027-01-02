import { createHash } from "node:crypto";
import { videoInvitationEmail } from "./email.js";
import { attachmentBudget } from "./config.js";

export async function prepareVideoDelivery({
  order,
  item,
  product,
  render,
  siteURL = "https://vizhainvites.com",
}) {
  if (
    !order?.id ||
    !item?.id ||
    item.origin !== "video" ||
    typeof item.videoId !== "string" ||
    !item.videoId.trim() ||
    product?.format !== "video-invitation" ||
    product.videoId !== item.videoId ||
    Number(product?.id) !== Number(item.design) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.customer?.email || "") ||
    !order.customer?.name?.trim()
  )
    throw new Error("Order and video recipient details are incomplete.");
  const bytes = await render(
    item.videoId,
    item.fields,
    item.language,
    item.fontStyle,
  );
  if (!Buffer.isBuffer(bytes) || bytes.length < 30)
    throw new Error("The rendered invitation is not a valid MP4 video.");
  if (4 * Math.ceil(bytes.length / 3) > attachmentBudget)
    throw new Error(
      "The 1080p video is outside the email attachment size limit.",
    );
  // MP4 files begin with an ISO BMFF ftyp box. The renderer also validates
  // dimensions and codec before returning these bytes.
  if (bytes.toString("ascii", 4, 8) !== "ftyp")
    throw new Error("The rendered invitation is not a valid MP4 video.");
  const slug =
    product.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 150) || "invitation";
  const filename = `${slug}-1080p.mp4`;
  const message = {
    to: order.customer.email,
    ...videoInvitationEmail({
      customerName: order.customer.name,
      orderNumber: order.number || order.id,
      invitationName: product.name,
      siteURL,
      filename,
      bytes: bytes.length,
    }),
    attachments: [
      {
        filename,
        content: bytes.toString("base64"),
        content_type: "video/mp4",
      },
    ],
  };
  const key = createHash("sha256")
    .update(JSON.stringify([order.id, item.id, "video-delivery-v1"]))
    .digest("hex");
  return { key: `video-invitation/${key}`, itemId: item.id, message };
}
