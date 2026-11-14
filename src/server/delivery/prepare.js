import { createHash } from "node:crypto";
import initializeDocument from "../../features/studio/controller/studio-document.js";
import {
  importedDocument,
  importedLinkError,
  isImportedTemplate,
} from "../../features/personalization/imported-template.js";
import { invitationEmail } from "./email.js";
import { attachmentBudget } from "./config.js";

const services = {};
initializeDocument({}, services);
export const deliveryDocument = services.VizhaStudio;

// Freeze these snapshots in a trusted order store when checkout is implemented.
// Never resolve an order from the buyer's current browser cart at send time.
export function resolveDeliveryDocument(item, product) {
  let raw;
  if (item.document) raw = item.document;
  else if (item.origin === "basic" && isImportedTemplate(product)) {
    if (!item.basic?.templateValues)
      throw new Error("Missing personalized invitation wording.");
    const originalProduct = product.legacyTemplateDocument
      ? { ...product, templateDocument: product.legacyTemplateDocument }
      : product;
    const error = importedLinkError(item.basic, originalProduct);
    if (error) throw new Error(error);
    raw = importedDocument(item.basic, originalProduct);
  }
  if (!raw)
    throw new Error(
      "No supported invitation snapshot was saved with this item.",
    );
  if (Number(raw.design) !== Number(item.design))
    throw new Error("The saved document belongs to a different invitation.");
  const doc = deliveryDocument.validate(raw);
  if (!doc || !doc.layers?.length)
    throw new Error("Invalid invitation document.");
  const original = [raw, ...(raw.pages || [])];
  const pages = [doc, ...(doc.pages || [])];
  if (
    pages.length !== original.length ||
    pages.some((p, i) => p.layers.length !== original[i].layers.length)
  )
    throw new Error(
      "The invitation contains invalid pages or layers; delivery stopped.",
    );
  return doc;
}

export function orderedPages(doc) {
  return [doc, ...(doc.pages || [])].sort(
    (a, b) => (a.pageOrder || 0) - (b.pageOrder || 0),
  );
}

// PNG attachments use a conservative 18MB encoded budget for common inboxes.
// Larger packages need a private download URL; never omit a page or reduce quality.
export async function prepareInvitationDelivery({
  order,
  item,
  product,
  render,
  siteURL,
  downloadURL,
}) {
  if (
    !order.id ||
    !item.id ||
    !order.customer?.name ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.customer.email)
  )
    throw new Error("Order and recipient details are incomplete.");
  if (Number(product.id) !== Number(item.design))
    throw new Error("Invitation does not match its product.");
  const doc = resolveDeliveryDocument(item, product);
  const sourcePages = orderedPages(doc);
  const rendered = await render(doc, { basic: item.origin === "basic" });
  if (rendered.length !== sourcePages.length)
    throw new Error("Not all invitation pages were rendered.");
  const slug =
    product.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "invitation";
  const pages = rendered.map((page, i) => {
    const bytes = Buffer.from(page.png);
    if (
      bytes.length < 24 ||
      bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
      bytes.toString("ascii", 12, 16) !== "IHDR"
    )
      throw new Error(`Page ${i + 1} is not a PNG image.`);
    const width = bytes.readUInt32BE(16),
      height = bytes.readUInt32BE(20);
    if (
      page.pageId !== sourcePages[i].pageId ||
      width !== page.width ||
      height !== page.height ||
      width < sourcePages[i].width ||
      height < sourcePages[i].height
    )
      throw new Error(
        `Page ${i + 1} is missing, out of order or below original resolution.`,
      );
    return {
      filename: `${slug}-page-${String(i + 1).padStart(2, "0")}.png`,
      width,
      height,
      content: bytes.toString("base64"),
    };
  });
  const attached =
    pages.reduce((sum, p) => sum + p.content.length, 0) < attachmentBudget;
  if (!attached && !downloadURL)
    throw new Error(
      "This invitation needs private download storage before it can be emailed; all pages have been preserved.",
    );
  const email = invitationEmail({
    customerName: order.customer.name,
    orderNumber: order.number || order.id,
    invitationName: product.name,
    pages,
    siteURL,
    downloadURL,
    attached,
  });
  const key = createHash("sha256")
    .update(JSON.stringify([order.id, item.id, "invitation-delivery-v1"]))
    .digest("hex");
  return {
    key: `invitation/${key}`,
    itemId: item.id,
    pages: pages.map(({ filename, width, height }) => ({
      filename,
      width,
      height,
    })),
    message: {
      to: order.customer.email,
      ...email,
      attachments: attached
        ? pages.map(({ filename, content }) => ({
            filename,
            content,
            content_type: "image/png",
          }))
        : [],
    },
  };
}

// Run only in a trusted worker with an authoritative order + atomic durable ledger.
// A Next client/cart request must never call this directly or assert payment status.
export async function deliverOrder(orderId, { orders, ledger, prepare, send }) {
  const order = await orders.getPaidOrder(orderId);
  if (!order || order.id !== orderId || order.paymentStatus !== "paid")
    throw new Error(
      "A verified paid order is required for invitation delivery.",
    );
  if (
    !order.items?.length ||
    new Set(order.items.map((i) => i.id)).size !== order.items.length
  )
    throw new Error("Order item IDs must be unique.");
  const results = [];
  for (const item of order.items) {
    // claim must be atomic; accepted or uncertain jobs must not be claimed again.
    const claim = await ledger.claim(order.id, item.id);
    if (!claim) {
      results.push({ itemId: item.id, status: "already-claimed" });
      continue;
    }
    let requesting = false;
    try {
      const delivery = await prepare(order, item);
      await ledger.prepared(claim, delivery);
      requesting = true;
      const result = await send(delivery.message, delivery.key);
      await ledger.accepted(claim, result.id);
      results.push({
        itemId: item.id,
        status: "accepted",
        providerId: result.id,
      });
    } catch {
      // A timeout or failed ledger write can follow a successful provider send.
      // Keep it for reconciliation, never blindly re-send after the 24h key window.
      const status = requesting ? "needs-reconciliation" : "preparation-failed";
      await ledger.failed(claim, status);
      results.push({ itemId: item.id, status });
    }
  }
  return results;
}
