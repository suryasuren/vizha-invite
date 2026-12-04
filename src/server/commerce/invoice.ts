import PDFDocument from "pdfkit";
import path from "node:path";
import type { Pool } from "pg";
import { BackendError } from "../environment";

type InvoiceItem = {
  name: string;
  code: string | null;
  quantity: number | null;
  unitAmount: number | null;
};
type InvoicePayment = {
  paymentId: string;
  method: string;
  refundedAmount: number;
};
export type InvoiceOrder = {
  id: string;
  orderId: string;
  mode: string;
  status: string;
  currency: string;
  subtotal: number;
  discount: number;
  tax: number;
  amount: number;
  createdAt: Date | string;
  paidAt: Date | string | null;
  billing: {
    name?: string;
    email?: string;
    phone?: string;
    state?: string;
    invoice?: { company?: string; gstin?: string; billingAddress?: string };
  };
  items: InvoiceItem[];
  payments: InvoicePayment[];
};
export async function invoiceOrder(
  pool: Pool,
  userId: string,
  id: string,
): Promise<InvoiceOrder> {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    throw new BackendError("Invoice not found.", 404, "NOT_FOUND");
  const { rows } = await pool.query<InvoiceOrder>(
    `SELECT o.id,o.provider_order_id AS "orderId",o.mode,o.status,o.currency,o.subtotal,o.discount,o.tax,o.amount,
      o.created_at AS "createdAt",o.paid_at AS "paidAt",o.billing_snapshot AS billing,
      coalesce((SELECT jsonb_agg(jsonb_build_object('name',i.product_name,'code',i.snapshot->>'productCode',
        'quantity',i.snapshot->'quantity','unitAmount',i.snapshot->'unitAmount') ORDER BY i.source_item_id)
        FROM order_items i WHERE i.order_id=o.id),'[]'::jsonb) AS items,
      coalesce((SELECT jsonb_agg(jsonb_build_object('paymentId',p.provider_payment_id,'method',p.method,'refundedAmount',p.refunded_amount) ORDER BY p.verified_at)
        FROM payments p WHERE p.order_id=o.id),'[]'::jsonb) AS payments
    FROM orders o WHERE o.id=$1 AND o.user_id=$2 AND o.status IN ('paid','refunded')`,
    [id, userId],
  );
  if (!rows[0]) throw new BackendError("Invoice not found.", 404, "NOT_FOUND");
  return rows[0];
}

// Purchase snapshots supply every name and amount. Current profile/catalogue edits
// never alter an invoice; test orders are explicitly marked on the document.
export async function invoicePDF(order: InvoiceOrder): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: 48,
    bufferPages: true,
    info: { Title: `Invoice ${order.orderId}`, Author: "Vizha Invites" },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const scripts = ["devanagari", "tamil", "telugu", "kannada", "malayalam"];
  scripts.forEach((script) =>
    doc.registerFont(
      script,
      path.join(
        process.cwd(),
        "src/server/commerce/invoice-fonts",
        `wording-sans-${script}-400-0.ttf`,
      ),
    ),
  );
  const colour = {
    wine: "#79132f",
    ink: "#2b2026",
    muted: "#76666b",
    line: "#e7dcd5",
  };
  const amount = (value: number) =>
    `${order.currency} ${(value / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const text = (
    value: unknown,
    x: number,
    y: number,
    width = 499,
    size = 10,
    color = colour.ink,
  ) => {
    const safe = String(value ?? "").replace(/[\x00-\x1f]/g, " ");
    const runs = safe
      .split(
        /([\u0900-\u097f]+|[\u0b80-\u0bff]+|[\u0c00-\u0c7f]+|[\u0c80-\u0cff]+|[\u0d00-\u0d7f]+)/,
      )
      .filter(Boolean);
    if (!runs.length) return y;
    doc.fillColor(color).fontSize(size);
    runs.forEach((run, i) => {
      const c = run.codePointAt(0)!;
      const font =
        c >= 0x900 && c <= 0x97f
          ? "devanagari"
          : c >= 0xb80 && c <= 0xbff
            ? "tamil"
            : c >= 0xc00 && c <= 0xc7f
              ? "telugu"
              : c >= 0xc80 && c <= 0xcff
                ? "kannada"
                : c >= 0xd00 && c <= 0xd7f
                  ? "malayalam"
                  : "Helvetica";
      doc.font(font);
      if (!i)
        doc.text(run, x, y, { width, continued: runs.length > 1, lineGap: 3 });
      else doc.text(run, { width, continued: i < runs.length - 1, lineGap: 3 });
    });
    return doc.y;
  };
  const line = (y: number) =>
    doc
      .moveTo(48, y)
      .lineTo(547, y)
      .lineWidth(0.5)
      .strokeColor(colour.line)
      .stroke();
  doc.rect(0, 0, 595.28, 12).fill(colour.wine);
  text("Vizha Invites", 48, 43, 280, 24, colour.wine);
  text(
    order.mode === "test" ? "TEST INVOICE" : "INVOICE",
    405,
    49,
    142,
    14,
    colour.wine,
  );
  text("Made for your beautiful beginnings.", 48, 76, 310, 10, colour.muted);
  let y = 110;
  if (order.mode === "test") {
    doc.roundedRect(48, y, 499, 32, 5).fill("#f8ecee");
    text(
      "Test transaction. No money charged. Not a tax invoice.",
      60,
      y + 10,
      475,
      10,
      colour.wine,
    );
    y += 53;
  }
  text("Billed to", 48, y, 285, 10, colour.muted);
  text("Invoice reference", 365, y, 182, 10, colour.muted);
  const referenceBottom = text(order.orderId, 365, y + 19, 182, 10);
  const date = new Date(order.paidAt || order.createdAt).toLocaleDateString(
    "en-IN",
    {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    },
  );
  text(date, 365, referenceBottom + 8, 182, 10, colour.muted);
  let billingY = y + 19;
  const billing = order.billing || {};
  for (const value of [
    billing.name,
    billing.email,
    billing.phone,
    billing.state,
    billing.invoice?.company,
    billing.invoice?.gstin,
    billing.invoice?.billingAddress,
  ]) {
    if (value) billingY = text(value, 48, billingY, 285, 10) + 5;
  }
  y = Math.max(billingY, referenceBottom + 38) + 25;
  line(y);
  text("Invitation", 48, y + 14, 310, 10, colour.muted);
  text("Qty", 370, y + 14, 40, 10, colour.muted);
  text("Unit price", 435, y + 14, 112, 10, colour.muted);
  y += 45;
  for (const item of order.items) {
    if (y > 610) {
      doc.addPage();
      y = 55;
    }
    const end = text(item.name, 48, y, 300, 11);
    const detailEnd =
      item.code && item.code !== item.name
        ? text(item.code, 48, end + 4, 300, 9, colour.muted)
        : end;
    text(
      Number.isSafeInteger(item.quantity) && item.quantity! > 0
        ? item.quantity
        : "—",
      370,
      y,
      40,
      11,
    );
    text(
      Number.isSafeInteger(item.unitAmount) && item.unitAmount! >= 0
        ? amount(item.unitAmount!)
        : "—",
      435,
      y,
      112,
      10,
    );
    y = Math.max(y + 46, detailEnd + 18);
    line(y - 9);
  }
  if (y > 520) {
    doc.addPage();
    y = 55;
  }
  y += 10;
  for (const [label, value] of [
    ["Subtotal", order.subtotal],
    ["Discount", order.discount],
    ["Tax", order.tax],
  ] as const) {
    text(label, 330, y, 100, 10, colour.muted);
    text(
      `${label === "Discount" && value ? "- " : ""}${amount(value)}`,
      435,
      y,
      112,
      10,
    );
    y += 24;
  }
  doc.roundedRect(318, y, 229, 43, 5).fill("#f5ece5");
  text("Total", 330, y + 14, 100, 12, colour.wine);
  text(amount(order.amount), 435, y + 14, 112, 12, colour.wine);
  y += 65;
  const refunded = order.payments.reduce(
    (sum, payment) => sum + payment.refundedAmount,
    0,
  );
  if (refunded)
    y = text(`Refunded: ${amount(refunded)}`, 48, y, 499, 10, colour.wine) + 12;
  for (const payment of order.payments) {
    if (y > 690) {
      doc.addPage();
      y = 55;
    }
    y =
      text(
        `Payment: ${payment.paymentId}  |  ${payment.method.toUpperCase()}`,
        48,
        y,
        499,
        9,
        colour.muted,
      ) + 8;
  }
  const pages = doc.bufferedPageRange();
  for (let i = 0; i < pages.count; i++) {
    doc.switchToPage(i);
    line(755);
    text(
      order.mode === "test"
        ? "For testing only. This document records a simulated purchase."
        : "Purchase invoice. This document is not a GST tax invoice.",
      48,
      770,
      430,
      8,
      colour.muted,
    );
    text(`${i + 1} / ${pages.count}`, 510, 770, 37, 8, colour.muted);
  }
  doc.end();
  return finished;
}
