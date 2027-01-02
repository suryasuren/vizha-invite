import PDFDocument from "pdfkit";
import sharp from "sharp";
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

async function invitationPDF(pages) {
  // Embed each final JPEG without re-encoding. Stable metadata keeps retries
  // byte-identical when an archive was uploaded before a worker interruption.
  const doc = new PDFDocument({
    autoFirstPage: false,
    info: {
      Title: "Invitation",
      Author: "Vizha Invites",
      CreationDate: new Date(0),
    },
  });
  const chunks = [];
  const finished = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.once("error", reject);
    doc.once("end", () => resolve(Buffer.concat(chunks)));
  });
  for (const page of pages) {
    const width = (page.width * 72) / 300;
    const height = (page.height * 72) / 300;
    doc.addPage({ size: [width, height], margin: 0 });
    doc.image(page.jpeg, 0, 0, { width, height });
  }
  doc.end();
  return finished;
}

export async function prepareInvitationDelivery({
  order,
  item,
  product,
  render,
  siteURL,
  downloadURL,
  publishDownload,
}) {
  if (
    !order.id ||
    !item.id ||
    !["basic", "studio"].includes(item.origin) ||
    item.videoId != null ||
    product.videoId != null ||
    !["digital-e-invitation", "digital"].includes(product.format) ||
    !order.customer?.name ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.customer.email)
  )
    throw new Error("Order and recipient details are incomplete.");
  if (Number(product.id) !== Number(item.design))
    throw new Error("Invitation does not match its product.");
  const doc = resolveDeliveryDocument(item, product);
  const sourcePages = orderedPages(doc);
  const rendered = await render(doc, { basic: item.origin === "basic" });
  if (
    !rendered.length ||
    rendered.length > 12 ||
    rendered.length !== sourcePages.length
  )
    throw new Error("Not all invitation pages were rendered.");
  const slug =
    product.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 150) || "invitation";
  const pages = [];
  for (const [i, page] of rendered.entries()) {
    const { jpeg, width, height } = page;
    if (
      !Buffer.isBuffer(jpeg) ||
      jpeg.length < 4 ||
      jpeg.readUInt16BE(0) !== 0xffd8 ||
      jpeg.readUInt16BE(jpeg.length - 2) !== 0xffd9
    )
      throw new Error(`Page ${i + 1} is not a JPEG image.`);
    const meta = await sharp(jpeg).metadata();
    if (
      page.pageId !== sourcePages[i].pageId ||
      meta.format !== "jpeg" ||
      meta.width !== width ||
      meta.height !== height ||
      width < sourcePages[i].width ||
      height < sourcePages[i].height
    )
      throw new Error(
        `Page ${i + 1} is missing, out of order or below original resolution.`,
      );
    pages.push({
      filename: `${slug}-page-${String(i + 1).padStart(2, "0")}.jpg`,
      width,
      height,
      jpeg,
    });
  }
  const pdf = await invitationPDF(pages);
  const pdfFilename = `${slug}.pdf`;
  const files = [
    ...pages.map(({ filename, width, height, jpeg }) => ({
      filename,
      width,
      height,
      content: jpeg.toString("base64"),
      content_type: "image/jpeg",
    })),
    {
      filename: pdfFilename,
      content: pdf.toString("base64"),
      content_type: "application/pdf",
    },
  ];
  const attached =
    files.reduce((sum, file) => sum + file.content.length, 0) <=
    attachmentBudget;
  let downloadExpiresAt;
  if (!attached && !downloadURL && publishDownload) {
    const published = await publishDownload(files);
    downloadURL = published.url;
    downloadExpiresAt = published.expiresAt;
  }
  if (!attached && !downloadURL)
    throw new Error(
      "This invitation needs private download storage before it can be emailed; all pages have been preserved.",
    );
  const email = invitationEmail({
    customerName: order.customer.name,
    orderNumber: order.number || order.id,
    invitationName: product.name,
    pages,
    pdfFilename,
    siteURL,
    downloadURL,
    downloadExpiresAt,
    attached,
  });
  const key = createHash("sha256")
    .update(JSON.stringify([order.id, item.id, "invitation-delivery-v1"]))
    .digest("hex");
  return {
    key: `invitation/${key}`,
    itemId: item.id,
    pdfFilename,
    pages: pages.map(({ filename, width, height }) => ({
      filename,
      width,
      height,
    })),
    message: {
      to: order.customer.email,
      ...email,
      attachments: attached
        ? files.map(({ filename, content, content_type }) => ({
            filename,
            content,
            content_type,
          }))
        : [],
    },
  };
}
