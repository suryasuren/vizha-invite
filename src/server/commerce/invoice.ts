import PDFDocument from "pdfkit";
import path from "node:path";
import type { Pool } from "pg";
import { BackendError } from "../environment";

type InvoiceItem = {
  name: string;
  code: string | null;
  nameFields?: { label: string; text: string | null }[] | null;
  people?: string[] | null;
  quantity: number | null;
  unitAmount: number | null;
  discount?: number | null;
  tax?: number | null;
  amount?: number | null;
};
type InvoicePayment = {
  paymentId: string;
  method: string;
  refundedAmount: number;
};
type InvoiceOrder = {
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
const orderUUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// One invoice per order. Encode all 128 bits so distinct orders cannot
// collide, and never depend on mutable state such as payment status.
export function invoiceNumber(id: string): string {
  if (!orderUUID.test(id)) throw new Error("Invalid invoice order ID");
  const digits = BigInt("0x" + id.replaceAll("-", ""))
    .toString(36)
    .toUpperCase()
    .padStart(25, "0");
  return "INV-" + digits.match(/.{5}/g)!.join("-");
}

export async function invoiceOrder(
  pool: Pool,
  userId: string,
  id: string,
): Promise<InvoiceOrder> {
  if (!orderUUID.test(id))
    throw new BackendError("Invoice not found.", 404, "NOT_FOUND");
  // Keep artwork out of the invoice query result. For pre-snapshot templates,
  // use the original revision only to map saved wording to layer labels.
  const { rows } = await pool.query<InvoiceOrder>(
    `SELECT o.id,o.provider_order_id AS "orderId",o.mode,o.status,o.currency,o.subtotal,o.discount,o.tax,o.amount,
      o.created_at AS "createdAt",o.paid_at AS "paidAt",o.billing_snapshot AS billing,
      coalesce((SELECT jsonb_agg(jsonb_build_object('name',i.product_name,'code',coalesce(i.snapshot->>'productCode', f.product_code),
        'people',CASE WHEN doc IS NULL THEN i.snapshot#>'{basic,people}' END,
        'nameFields',(SELECT jsonb_agg(jsonb_build_object('label',layer->>'label',
          'text',CASE WHEN frozen IS NOT NULL THEN layer->>'text'
            ELSE wording->>(layer->>'id') END) ORDER BY position)
          FROM jsonb_array_elements(jsonb_path_query_array(doc,'$.layers[*]') ||
            jsonb_path_query_array(doc,'$.pages[*].layers[*]')) WITH ORDINALITY AS fields(layer,position)
          WHERE layer->>'type'='text' AND layer->>'hidden' IS DISTINCT FROM 'true'
            AND layer->>'label' ~* '(groom|bride)'),
        'quantity',coalesce(to_jsonb(f.quantity),i.snapshot->'quantity'),
        'unitAmount',coalesce(to_jsonb(f.unit_amount),i.snapshot->'unitAmount'),
        'discount',f.discount,'tax',f.tax,'amount',f.amount) ORDER BY i.source_item_id)
        FROM order_items i LEFT JOIN order_item_financials f ON f.order_item_id=i.id
        CROSS JOIN LATERAL (SELECT nullif(i.snapshot->'document','null'::jsonb) AS frozen,
          i.snapshot#>'{basic,templateValues}' AS wording) saved
        LEFT JOIN product_template_revisions r ON frozen IS NULL AND jsonb_typeof(wording)='object'
          AND r.revision='legacy-v1' AND r.product_id=(SELECT id FROM products WHERE legacy_design_id=i.product_id)
        CROSS JOIN LATERAL (SELECT coalesce(frozen,r.document) AS doc) invitation
        WHERE i.order_id=o.id),'[]'::jsonb) AS items,
      coalesce((SELECT jsonb_agg(jsonb_build_object('paymentId',p.provider_payment_id,'method',p.method,'refundedAmount',p.refunded_amount) ORDER BY p.verified_at)
        FROM payments p WHERE p.order_id=o.id AND p.status IN ('captured','refunded')),'[]'::jsonb) AS payments
    FROM orders o WHERE o.id=$1 AND o.user_id=$2 AND o.status IN ('paid','refunded')`,
    [id, userId],
  );
  if (!rows[0]) throw new BackendError("Invoice not found.", 404, "NOT_FOUND");
  return rows[0];
}

export async function invoicePDF(order: InvoiceOrder): Promise<Buffer> {
  const invoiceNo = invoiceNumber(order.id);
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    info: { Title: `Vizha Invites · ${invoiceNo}`, Author: "Vizha Invites" },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const fonts = path.join(process.cwd(), "src/server/commerce/invoice-fonts");
  doc.registerFont("body", path.join(fonts, "Capriola-Regular.ttf"));
  doc.registerFont(
    "heading",
    path.join(fonts, "BricolageGrotesque-ExtraBold.ttf"),
  );
  const scripts = ["devanagari", "tamil", "telugu", "kannada", "malayalam"];
  scripts.forEach((script) =>
    doc.registerFont(
      script,
      path.join(fonts, `wording-sans-${script}-400-0.ttf`),
    ),
  );
  const wine = "#681f35",
    ink = "#251e22",
    muted = "#70636a",
    rule = "#eadfde";
  const left = 42,
    right = doc.page.width - left,
    width = right - left;
  const number = (paise: number) =>
    (paise / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  const amount = (paise: number) => `${order.currency} ${number(paise)}`;
  const line = (y: number, start = left, end = right) =>
    doc.moveTo(start, y).lineTo(end, y).lineWidth(0.6).stroke(rule);

  // Measure and draw the same script runs on a shared baseline. A cell never
  // starts PDFKit's flowing text wrapper, which could create a second page.
  function runs(value: string, size: number, bold = false) {
    return value
      .split(
        /([\u0900-\u097f]+|[\u0b80-\u0bff]+|[\u0c00-\u0c7f]+|[\u0c80-\u0cff]+|[\u0d00-\u0d7f]+)/,
      )
      .filter(Boolean)
      .map((part) => {
        const font = /[\u0900-\u097f]/.test(part)
          ? "devanagari"
          : /[\u0b80-\u0bff]/.test(part)
            ? "tamil"
            : /[\u0c00-\u0c7f]/.test(part)
              ? "telugu"
              : /[\u0c80-\u0cff]/.test(part)
                ? "kannada"
                : /[\u0d00-\u0d7f]/.test(part)
                  ? "malayalam"
                  : bold
                    ? "heading"
                    : "body";
        const length = doc.font(font).fontSize(size).widthOfString(part);
        return { part, font, length };
      });
  }
  const clean = (value: string) => value.replace(/[\x00-\x1f\s]+/g, " ").trim();
  function text(
    value: string,
    x: number,
    y: number,
    space: number,
    size = 9.5,
    color = ink,
    bold = false,
    alignRight = false,
  ) {
    const parts = runs(clean(value), size, bold);
    const length = parts.reduce((sum, part) => sum + part.length, 0);
    if (!length) return;
    const scale = Math.min(1, space / length);
    const offset = alignRight ? space - length * scale : 0;
    doc
      .save()
      .translate(x + offset, y)
      .scale(scale, Math.max(0.82, scale))
      .fillColor(color);
    let cursor = 0;
    for (const part of parts) {
      doc.font(part.font).fontSize(size).text(part.part, cursor, 0, {
        lineBreak: false,
        baseline: "alphabetic",
      });
      cursor += part.length;
    }
    doc.restore();
  }
  // Wrap long fields at spaces, or at grapheme boundaries for unbroken values.
  // Reserve the last line for the full remaining value, including long IDs.
  function wrap(
    value: string,
    space: number,
    size: number,
    limit: number,
    bold = false,
  ) {
    const measure = (s: string) =>
      runs(s, size, bold).reduce((sum, part) => sum + part.length, 0);
    const lines: string[] = [];
    let rest = clean(value);
    while (lines.length < limit - 1 && measure(rest) > space) {
      const parts = Array.from(
        new Intl.Segmenter().segment(rest),
        (entry) => entry.segment,
      );
      let low = 1,
        high = parts.length;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (measure(parts.slice(0, mid).join("")) <= space) low = mid;
        else high = mid - 1;
      }
      const prefix = parts.slice(0, low).join("");
      const split = prefix.lastIndexOf(" ");
      const end = split > prefix.length / 2 ? split : prefix.length;
      lines.push(rest.slice(0, end));
      rest = rest.slice(end).trimStart();
    }
    if (rest) lines.push(rest);
    return lines;
  }

  const date = new Date(order.paidAt || order.createdAt).toLocaleDateString(
    "en-IN",
    {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    },
  );
  const test = order.mode === "test";
  const refunded = order.payments.reduce((sum, p) => sum + p.refundedAmount, 0);
  const refund = order.status === "refunded" || refunded > 0;

  const status = !refund
    ? "Paid"
    : refunded && refunded < order.amount
      ? "Partially refunded"
      : "Refunded";
  const endText = (
    value: string,
    end: number,
    y: number,
    space: number,
    size = 9.5,
    color = ink,
    bold = false,
  ) => text(value, end - space, y, space, size, color, bold, true);

  doc.rect(0, 0, doc.page.width, doc.page.height).fill("#ffffff");
  doc.image(
    path.join(process.cwd(), "src/server/commerce/vizha-p7-emblem.png"),
    left - 3,
    39,
    { width: 39 },
  );
  text("Vizha Invites", left + 44, 57, 180, 15, wine, true);
  text("Digital invitations", left + 44, 72, 180, 8.5, muted);
  endText(test ? "Test invoice" : "Invoice", right, 57, 190, 16, ink, true);
  const statusColor = refund ? wine : "#256342";
  const statusWidth = doc.font("body").fontSize(9).widthOfString(status);
  doc.circle(right - statusWidth - 8, 69, 2.5).fill(statusColor);
  endText(status, right, 72, 160, 9, statusColor);
  line(98);
  doc
    .moveTo(left, 98)
    .lineTo(left + 39, 98)
    .lineWidth(1.4)
    .stroke("#b58a4b");

  // Keep the billing identity and order references aligned even on older
  // invoices that have a company name, GSTIN and full billing address.
  const billing = order.billing || {};
  const business = billing.invoice;
  const detailsX = 314;
  text("BILLED TO", left, 129, 225, 8.5, wine, true);
  text("ORDER DETAILS", detailsX, 129, 230, 8.5, wine, true);
  let billingY = 152;
  for (const [value, size, bold, maxLines] of [
    [billing.name, 11, true, 2],
    [billing.email, (billing.email?.length ?? 0) > 88 ? 8 : 9, false, 5],
    [billing.phone, 9, false, 1],
    [billing.state, 9, false, 1],
  ] as const) {
    if (!value) continue;
    for (const row of wrap(value, 242, size, maxLines, bold)) {
      text(row, left, billingY, 242, size, ink, bold);
      billingY += business || (maxLines === 5 && size === 8) ? size + 4 : 17;
    }
  }
  const fields = [
    ["Invoice no.", invoiceNo],
    ["Invoice date", date],
    ["Order ID", order.orderId],
    ["Items", String(order.items.length)],
    ["Currency", order.currency],
  ];
  fields.forEach(([label, value], i) => {
    text(label, detailsX, 152 + i * 17, 70, 8.75, muted);
    endText(value, right, 152 + i * 17, right - detailsX - 64, 9, ink, i === 0);
  });

  let y = Math.max(239, billingY + 6);
  if (business) {
    const identity = [
      business.company,
      business.gstin && `GSTIN ${business.gstin}`,
    ]
      .filter(Boolean)
      .join(" · ");
    for (const row of [
      ...wrap(identity, width, 8.5, 2),
      ...wrap(business.billingAddress || "", width, 8.5, 6),
    ]) {
      text(row, left, y, width, 8.5, muted);
      y += 11;
    }
  }
  y += 16;

  // Use the amounts recorded for each line. Legacy orders with no saved
  // allocations show the pre-tax line value and the tax at order level.
  const allocated = order.items.every(
    (item) =>
      Number.isSafeInteger(item.amount) &&
      Number.isSafeInteger(item.tax) &&
      Number.isSafeInteger(item.discount),
  );
  const showDiscount = allocated && order.discount > 0;
  const nameWidth = showDiscount ? 163 : allocated ? 211 : 252;
  const qtyEnd = left + nameWidth + 47;
  const rateEnd = showDiscount ? 326 : allocated ? 393 : 445;
  const valueEnd = right - 12;
  doc.roundedRect(left, y, width, 31, 5).fill("#f6f1f0");
  text("Item", left + 12, y + 19.5, 140, 9.5, wine, true);
  endText("Qty", qtyEnd, y + 19.5, 28, 9.5, wine, true);
  endText("Unit price", rateEnd, y + 19.5, 61, 9.5, wine, true);
  if (showDiscount) endText("Discount", 393, y + 19.5, 52, 9.5, wine, true);
  if (allocated) endText("GST", 460, y + 19.5, 56, 9.5, wine, true);
  endText(
    allocated ? "Amount" : "Subtotal",
    valueEnd,
    y + 19.5,
    72,
    9.5,
    wine,
    true,
  );
  y += 31;

  const rowHeight = Math.min(60, (566 - y) / Math.max(order.items.length, 1));
  const step = Math.min(14, rowHeight / 3.35);
  const itemSize = Math.min(10.5, step * 0.86);
  for (const [index, item] of order.items.entries()) {
    const code = item.code && item.code !== item.name ? item.code : null;
    const name = wrap(item.name, nameWidth, itemSize, 2, true);
    const baseline = y + rowHeight / 2 + 3;
    const first =
      baseline - ((name.length - 1 + Number(Boolean(code))) * step) / 2;
    text(String(index + 1).padStart(2, "0"), left + 12, first, 16, 8, muted);
    name.forEach((row, i) =>
      text(row, left + 32, first + i * step, nameWidth, itemSize, ink, true),
    );
    if (code)
      text(
        code,
        left + 32,
        first + name.length * step,
        nameWidth,
        Math.min(itemSize, 8.25),
        muted,
      );
    const qty =
      item.quantity && item.quantity > 0 && Number.isSafeInteger(item.quantity)
        ? item.quantity
        : null;
    const unit =
      item.unitAmount !== null &&
      item.unitAmount >= 0 &&
      Number.isSafeInteger(item.unitAmount)
        ? item.unitAmount
        : null;
    const total = allocated
      ? item.amount
      : unit !== null && qty
        ? unit * qty
        : null;
    endText(qty ? String(qty) : "—", qtyEnd, baseline, 27, 9);
    endText(unit === null ? "—" : number(unit), rateEnd, baseline, 56, 9);
    if (showDiscount) endText(number(item.discount!), 393, baseline, 50, 9);
    if (allocated) endText(number(item.tax!), 460, baseline, 57, 9);
    endText(
      total == null ? "—" : number(total),
      valueEnd,
      baseline,
      69,
      10,
      ink,
      true,
    );
    y += rowHeight;
    line(y);
  }
  y += 32;
  text("PAYMENT DETAILS", left, y, 210, 8.5, wine, true);
  const payments = order.payments;
  if (!payments.length) text("See order history", left, y + 22, 225, 9, muted);
  else if (payments.length === 1) {
    const payment = payments[0];
    text("Payment ID", left, y + 22, 68, 8.75, muted);
    text(payment.paymentId, left + 73, y + 22, 174, 9);
    text("Method", left, y + 41, 68, 8.75, muted);
    text(
      payment.method && payment.method !== "unknown"
        ? payment.method.toUpperCase()
        : "Not recorded",
      left + 73,
      y + 41,
      174,
      9,
    );
  } else {
    payments.slice(0, 6).forEach((payment, index) => {
      text(payment.paymentId, left, y + 21 + index * 15, 176, 8.5);
      text(
        payment.method?.toUpperCase() || "—",
        left + 180,
        y + 21 + index * 15,
        62,
        8.5,
        muted,
      );
    });
    if (payments.length > 6)
      text(
        "Additional payments in order history",
        left,
        y + 112,
        245,
        8.5,
        muted,
      );
  }
  const totals = [
    ["Subtotal", amount(order.subtotal)],
    ...(order.discount
      ? [
          ["Discount", `− ${amount(order.discount)}`],
          ["After discount", amount(order.subtotal - order.discount)],
        ]
      : []),
    ["GST", amount(order.tax)],
  ];
  for (const [label, value] of totals) {
    text(label, detailsX, y, 100, 9, muted);
    endText(value, valueEnd, y, 132, 9.5);
    y += 21;
  }
  line(y - 8, detailsX, right);
  text("Total", detailsX, y + 15, 94, 12, wine, true);
  endText(amount(order.amount), valueEnd, y + 15, 153, 13, wine, true);
  if (refunded) {
    text("Refunded", detailsX, y + 36, 108, 9, muted);
    endText(amount(refunded), valueEnd, y + 36, 130, 9.5);
  }

  // No personal contact details in the brand footer.
  const bottom = doc.page.height - 80;
  const centre = doc.page.width / 2;
  line(bottom, left, centre - 13);
  line(bottom, centre + 13, right);
  doc
    .save()
    .translate(centre, bottom)
    .path("M0 -6 Q1 -1 5 0 Q1 1 0 6 Q-1 1 -5 0 Q-1 -1 0 -6 Z")
    .fill("#b58a4b")
    .restore();
  text(
    "Thank you for choosing Vizha Invites.",
    left,
    bottom + 22,
    300,
    10,
    ink,
    true,
  );
  endText("vizhainvites.com/help", right, bottom + 22, 185, 8.75, wine);
  doc.link(right - 105, bottom + 10, 105, 16, "https://vizhainvites.com/help/");
  text(
    test
      ? "Test transaction. No money was charged. This is not a tax invoice."
      : "Purchase invoice. This is not a GST tax invoice.",
    left,
    bottom + 40,
    425,
    8,
    muted,
  );
  endText("1 of 1", right, bottom + 40, 70, 8, muted);
  doc.end();
  return finished;
}
