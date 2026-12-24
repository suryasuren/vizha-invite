import { invoiceDisposition } from "@/lib/invoice-filename.js";
import { observed } from "@/server/observability-next";
import { requireUser } from "@/server/auth/authorization";
import {
  invoiceNumber,
  invoiceOrder,
  invoicePDF,
} from "@/server/commerce/invoice";
import { apiError } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
export const GET = observed(
  "invoice.download",
  async (request: Request, context: { params: Promise<{ id: string }> }) => {
    try {
      const { user, pool } = await requireUser(
        request.headers,
        true,
        "orders:read",
      );
      const { id } = await context.params;
      const order = await invoiceOrder(pool, user.id, id);
      const pdf = await invoicePDF(order);
      return new Response(new Uint8Array(pdf), {
        headers: {
          ...privateHeaders,
          "Content-Type": "application/pdf",
          "Content-Disposition": invoiceDisposition(
            order.items,
            invoiceNumber(order.id),
          ),
          "Content-Length": String(pdf.byteLength),
        },
      });
    } catch (error) {
      const response = apiError(error);
      for (const [key, value] of Object.entries(privateHeaders))
        response.headers.set(key, value);
      return response;
    }
  },
  { representation: "download" },
);
