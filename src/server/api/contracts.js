import { z } from "zod";
import {
  adminRequestSchemas,
  adminResponseSchemas,
} from "../admin/contracts.js";
import { errorCodes, isErrorCodeForStatus } from "./errors.js";
import { checkoutStates } from "../../features/cart/checkout-options.js";
import { ResponseContractError } from "./response-error.js";

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ""))
  .transform((v) => (/^[6-9]\d{9}$/.test(v) ? `+91${v}` : v))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/));
export const profileInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .refine((v) => !/[\x00-\x1f<>]/.test(v)),
    mobile: phone,
    state: z.enum(checkoutStates),
    whatsappMobile: phone,
    photo: z
      .string()
      .max(350000)
      .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
      .nullable()
      .optional(),
  })
  .strict();

const object = z.strictObject;
const orderDelivery = z
  .enum([
    "not_queued",
    "queued",
    "leased",
    "sending",
    "accepted",
    "delivered",
    "delayed",
    "bounced",
    "failed",
    "suppressed",
    "uncertain",
    "dead",
    "cancelled",
  ])
  .optional();
const text = z.string();
const id = text.min(1);
const money = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const page = z.number().int().min(1).max(10000);
const timestamp = z.iso.datetime({ offset: true });
const jsonObject = z.record(z.string(), z.unknown());
const category = object({ slug: id, name: text });
export const cartItemSchema = z
  .looseObject({
    version: z.literal(1),
    id: text.regex(/^[a-zA-Z0-9-]{1,80}$/),
    design: z.number().int().positive(),
    language: z.enum(["ta", "te", "kn", "ml", "hi", "en"]),
    origin: z.enum(["basic", "studio", "video"]),
    basic: z.unknown().optional(),
    document: z.unknown().optional(),
    videoId: z.uuid().optional(),
    fields: z.record(z.string().min(1).max(100), text.max(500)).optional(),
    fontStyle: text.max(80).optional(),
    updatedAt: z.number().nonnegative(),
  })
  .superRefine((item, context) => {
    if (item.origin === "video" && (!item.videoId || !item.fields))
      context.addIssue({
        code: "custom",
        message: "Video personalization is missing.",
      });
    if (
      item.origin !== "video" &&
      (item.videoId || item.fields || item.fontStyle)
    )
      context.addIssue({
        code: "custom",
        message: "Video data does not belong to this invitation.",
      });
  });
export const cartWriteSchema = object({
  revision: money,
  items: z.array(cartItemSchema).max(5),
});
export const cartMutationSchema = object({
  expectedUpdatedAt: money.nullable(),
  item: cartItemSchema.optional(),
});
export const requestSchemas = {
  ...adminRequestSchemas,
  photoStart: object({
    sha256: text.regex(/^[a-f0-9]{64}$/),
    bytes: z.number().int().min(1).max(5242880),
    mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
    name: text
      .min(1)
      .max(70)
      .regex(/^[^\x00-\x1f<>]+$/),
  }),
  photoChunk: object({
    sha256: text.regex(/^[a-f0-9]{64}$/),
    base64: text
      .min(4)
      .max(699052)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }),
  photoLabels: object({
    name: text
      .min(1)
      .max(70)
      .regex(/^[^\x00-\x1f<>]+$/),
    collection: text.max(40).regex(/^[^\x00-\x1f<>]*$/),
  }),
  profile: profileInputSchema,
  cart: cartWriteSchema,
  cartItem: cartMutationSchema,
  otp: z.looseObject({
    email: z.string().trim().email().max(254),
    admin: z.boolean().optional(),
  }),
  signIn: z.looseObject({
    email: z.string().trim().email().max(254),
    otp: text.regex(/^\d{6}$/),
  }),
  signOut: z.json(),
  paymentStatus: z.looseObject({ orderId: text.regex(/^order_[A-Za-z0-9]+$/) }),
  paymentVerify: z.looseObject({
    orderId: text.regex(/^order_[A-Za-z0-9]+$/),
    razorpay_order_id: text.regex(/^order_[A-Za-z0-9]+$/),
    razorpay_payment_id: text.regex(/^pay_[A-Za-z0-9]+$/),
    razorpay_signature: text.regex(/^[a-f0-9]{64}$/i),
  }),
  paymentOrder: z.looseObject({
    items: z
      .array(
        z.looseObject({
          id: cartItemSchema.shape.id,
          updatedAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        }),
      )
      .min(1)
      .max(5),
    details: z.looseObject({
      phone: text,
      country: text,
      state: text.optional(),
      region: text.optional(),
    }),
    coupon: text.nullable().optional(),
  }),
  resendEvent: z.looseObject({
    type: text.min(1).max(80),
    created_at: z.iso.datetime({ offset: true }),
    data: z.looseObject({
      email_id: z.uuid(),
      to: z.array(text.max(512)).min(1).max(50),
    }),
  }),
  webhook: z.looseObject({
    event: text.min(1).max(100),
    payload: jsonObject.optional(),
  }),
  // Anonymous page-speed readings from src/lib/performance.js.
  webVitals: object({
    route: text.max(200),
    viewport: z.enum(["mobile", "desktop"]),
    network: z.enum(["slow-2g", "2g", "3g", "4g", "unknown"]),
    metrics: z
      .array(
        object({
          name: z.enum(["CLS", "INP", "LCP", "FCP", "TTFB"]),
          value: z.number().min(0).max(600000),
          rating: z.enum(["good", "needs-improvement", "poor"]),
          id: text.regex(/^[A-Za-z0-9.-]{1,64}$/),
          navigationType: z.enum([
            "navigate",
            "reload",
            "back-forward",
            "back-forward-cache",
            "prerender",
            "restore",
            "soft-navigation",
          ]),
        }),
      )
      .max(5),
    longTasks: object({
      count: z.number().int().min(0).max(100000),
      total: z.number().min(0).max(86400000),
      max: z.number().min(0).max(86400000),
    }),
  }),
};
// Card artwork per invitation language, when a design has more than one.
const languageImages = object({
  en: text.optional(),
  ta: text.optional(),
  te: text.optional(),
  kn: text.optional(),
  ml: text.optional(),
  hi: text.optional(),
});
const storefrontProduct = object({
  id: z.number().int().positive(),
  catalogProductId: z.uuid(),
  code: id,
  name: text,
  description: text,
  image: text,
  images: languageImages.optional(),
  categories: z.array(id),
  price: z.number().nonnegative(),
  unitAmount: money,
  format: id,
  language: id,
  languageLabel: id,
  languages: z.array(id),
  template: text.nullable(),
  templateDocument: jsonObject.nullable(),
  templateRevision: text.nullable(),
  pageCount: z.number().int().positive(),
  collection: text,
  searchTerms: text,
  status: id,
  available: z.boolean(),
  url: text,
  videoId: z.uuid().optional(),
});
const profile = object({
  name: text,
  mobile: text,
  state: text,
  whatsappMobile: text,
  photo: text.nullable().optional(),
});
const paymentState = {
  status: z.enum(["created", "pending", "paid", "failed", "refunded"]),
  orderId: id,
  mode: z.literal("test"),
  paymentId: id.optional(),
  declined: z.boolean().optional(),
  refundedAmount: money.optional(),
  amount: money.optional(),
  receipt: object({
    id: z.uuid(),
    paidAt: timestamp,
    itemCount: z.number().int().positive(),
  }).optional(),
};
const cart = { revision: money, items: z.array(cartItemSchema).max(5) };
const photoUpload = object({
  id: z.uuid(),
  sha256: text.regex(/^[a-f0-9]{64}$/),
  bytes: z.number().int().min(1).max(5242880),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  name: text.min(1).max(70),
  collection: text.max(40),
  state: z.enum(["pending", "complete"]),
  chunkBytes: z.literal(524288),
  parts: z.array(z.number().int().min(0).max(9)).max(10),
  expiresAt: timestamp,
});
export const responseSchemas = {
  ...adminResponseSchemas,
  photoUpload: object({ upload: photoUpload }),
  photoUploads: object({ userId: id, uploads: z.array(photoUpload).max(12) }),
  photoChunk: object({
    sha256: text.regex(/^[a-f0-9]{64}$/),
    base64: text
      .min(4)
      .max(699052)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }),
  error: object({
    error: id,
    code: z.enum(Object.keys(errorCodes)),
    requestId: z.uuid().optional(),
  }),
  health: object({ status: z.enum(["ready", "unavailable"]) }),
  webVitals: object({ accepted: z.literal(true) }),
  auth: object({ ok: z.literal(true), expiresIn: z.literal(300).optional() }),
  session: z.union([
    object({ user: z.null() }),
    object({
      user: object({ id, email: z.email(), name: text }),
      profile: object({
        name: text,
        mobile: text,
        state: text,
        whatsapp_mobile: text,
        onboarding_completed_at: timestamp,
      }).nullable(),
      needsOnboarding: z.boolean(),
      environment: z.enum(["staging", "production"]),
    }),
  ]),
  profile: object({ profile }),
  cart: object({ ...cart, userId: id, products: z.array(storefrontProduct) }),
  cartWrite: object(cart),
  catalogue: object({
    page,
    hasMore: z.boolean(),
    products: z
      .array(
        object({
          id: z.uuid(),
          designId: z.number().int().positive().nullable(),
          code: id,
          slug: id,
          name: text,
          description: text,
          previewImage: text.nullable(),
          productType: id,
          variantId: z.uuid(),
          sku: id,
          unitAmount: money,
          currency: id,
          categories: z.array(category),
        }),
      )
      .max(50),
    productTypes: z.array(
      object({
        id: z.uuid(),
        code: id,
        name: text,
        description: text,
        status: id,
      }),
    ),
    categories: z.array(
      object({ id: z.uuid(), slug: id, name: text, description: text }),
    ),
  }),
  storefront: object({
    products: z.array(storefrontProduct).max(50),
    page,
    hasMore: z.boolean(),
    featuredIds: z.array(z.number().int().positive()).max(50),
    homeFeaturedIds: z.array(z.number().int().positive()).max(50),
  }),
  orders: object({
    page,
    hasMore: z.boolean(),
    counts: object({
      all: z.number().int().nonnegative(),
      paid: z.number().int().nonnegative(),
      failed: z.number().int().nonnegative(),
      cancelled: z.number().int().nonnegative(),
    }),
    orders: z
      .array(
        object({
          id: z.uuid(),
          orderId: id,
          mode: z.enum(["test", "live"]),
          status: id,
          currency: id,
          amount: money,
          subtotal: money,
          discount: money,
          tax: money,
          createdAt: timestamp,
          paidAt: timestamp.nullable(),
          refunds: z
            .array(
              object({
                id: text,
                status: z.enum([
                  "requested",
                  "approved",
                  "rejected",
                  "pending",
                  "failed",
                  "processed",
                ]),
                amount: money,
                bank: text.nullable(),
              }),
            )
            .optional(),
          payments: z.array(
            object({
              paymentId: id,
              method: text.nullable(),
              amount: money,
              status: id,
              refundedAmount: money,
              verifiedAt: timestamp,
            }),
          ),
          items: z.array(
            object({
              name: text,
              productId: z.number().int().positive(),
              videoDelivery: orderDelivery,
              cardDelivery: orderDelivery,
            }),
          ),
        }),
      )
      .max(20),
  }),
  paymentConfig: object({
    enabled: z.literal(true),
    mode: z.literal("test"),
    pendingOrderId: id.nullable(),
  }),
  paymentStatus: object(paymentState),
  paymentOrder: object({
    ...paymentState,
    keyId: id,
    amount: money,
    currency: z.literal("INR"),
    totals: object({
      subtotal: money,
      discount: money,
      tax: money,
      total: money,
    }),
    prefill: object({ name: text, email: z.email(), contact: text }),
  }),
  webhook: object({ received: z.literal(true) }),
};

export function contractJSON(name, value, status = 200, extra = {}) {
  let body;
  try {
    body = JSON.stringify(value);
    const wire = JSON.parse(body);
    const schema = Object.hasOwn(responseSchemas, name)
      ? responseSchemas[name]
      : undefined;
    const validStatus =
      name === "error"
        ? isErrorCodeForStatus(wire?.code, status)
        : name === "health"
          ? status === (wire?.status === "ready" ? 200 : 503)
          : status === 200;
    if (!schema || !schema.safeParse(wire).success || !validStatus)
      throw new ResponseContractError();
  } catch {
    throw new ResponseContractError();
  }
  const headers = new Headers(extra);
  headers.set("Content-Type", "application/json");
  headers.set("X-Content-Type-Options", "nosniff");
  if (!headers.has("Cache-Control"))
    headers.set("Cache-Control", "no-store, private");
  if (
    !headers.has("Vary") &&
    !headers.get("Cache-Control").startsWith("public,")
  )
    headers.set("Vary", "Cookie");
  headers.delete("Content-Length");
  return new Response(body, { status, headers });
}
