import { z } from "zod";
const clean = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[^\x00-\x1f<>]+$/);
const siteLanguage = z.enum(["ta", "en", "hi", "kn", "te", "ml"]);
const layerId = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const translatedLayer = z.strictObject({
  text: z.string().max(2000),
  font: z.string().max(80),
  weight: z.number().optional(),
  size: z.number().finite().optional(),
  psdBaseline: z.number().finite().optional(),
  psdInset: z.number().finite().optional(),
});
const translationRow = z.strictObject({
  id: z.string(),
  label: z.string(),
  role: z.string(),
  method: z.string(),
  source: z.string(),
  text: z.string().nullable(),
  backTranslation: z.string(),
  verdict: z.string(),
  reason: z.string(),
  flags: z.array(z.string()),
});
// Responses use untyped records: the browser contract compiler checks
// objects with named fields only. Requests stay fully typed.
const translationState = z.strictObject({
  base: z.string(),
  rows: z.array(translationRow).max(400),
  layers: z.record(z.string(), z.unknown()),
  approved: z.boolean(),
  approvedBy: z.strictObject({ id: z.string(), email: z.string() }).nullable(),
  approvedAt: z.string().nullable(),
  cover: z.string().nullable(),
  translatedAt: z.string(),
  updatedAt: z.string(),
});
const translationJob = z.strictObject({
  id: z.uuid(),
  language: siteLanguage,
  state: z.enum(["queued", "running", "done", "failed"]),
  attempts: z.number().int().min(0).max(3),
  error: z.string().nullable(),
  createdAt: z.string(),
  finishedAt: z.string().nullable(),
});
const memberEmail = z.string().trim().email().max(254);
const rights = z.strictObject({
  upload: z.boolean(),
  review: z.boolean(),
  publish: z.boolean(),
});
const videoId = z.uuid();
const sha = z.string().regex(/^[a-f0-9]{64}$/);
const edit = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9.]{0,63}$/),
  value: z.string().max(400),
});
const orderStatus = z.enum([
  "created",
  "pending",
  "paid",
  "failed",
  "refunded",
]);
const orderMode = z.enum(["live", "test"]);
const nonnegative = z.number().int().nonnegative();
const orderTime = z.iso.datetime({ offset: true });
const orderItem = z.strictObject({
  code: z.string().nullable(),
  name: z.string(),
  kind: z.enum(["card", "video", "unknown"]),
  language: z.string().nullable(),
  delivery: z
    .enum([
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
    .nullable(),
  updated: orderTime.nullable(),
  attempts: nonnegative.nullable(),
  failure: z.string().nullable(),
});
export const adminRequestSchemas = {
  adminOrders: z.strictObject({
    page: z.number().int().min(1).max(1000000),
    q: z
      .string()
      .trim()
      .max(100)
      .regex(/^[^\x00-\x1f\x7f]*$/),
    kind: z.enum(["all", "card", "video"]),
    days: z.literal([0, 7, 15, 30, 60, 90]),
    status: z.union([z.literal("all"), orderStatus]),
    mode: z.union([z.literal("all"), orderMode]),
  }),
  adminVideoChange: z.discriminatedUnion("action", [
    z.strictObject({
      action: z.literal("clip"),
      id: videoId,
      proof: videoId,
      publication: videoId.nullable(),
      start: z.number().int().min(0).max(295),
      duration: z.number().int().min(5).max(10),
    }),
    z.strictObject({
      action: z.literal("review"),
      id: videoId,
      proof: videoId,
      category: videoId,
      cover: z.string().min(4).max(320000),
      rights: z.literal(true),
      publish: z.boolean(),
    }),
    z.strictObject({
      action: z.enum(["publish", "unpublish"]),
      id: videoId,
      publication: videoId,
    }),
    z.strictObject({
      action: z.literal("start"),
      title: clean.max(120),
      price: z.string().max(12),
      bytes: z.number().int().min(30).max(2147483648),
      sha256: sha,
    }),
    z.strictObject({
      action: z.literal("part"),
      id: videoId,
      index: z.number().int().min(0).max(682),
      sha256: sha,
      base64: z.string().min(4).max(4194304),
    }),
    z.strictObject({
      action: z.enum(["finish", "discard", "retry"]),
      id: videoId,
    }),
    z.strictObject({
      action: z.literal("proof"),
      id: videoId,
      values: z.array(edit).max(128),
      overrides: z.array(edit).max(512),
    }),
  ]),
  adminRoleChange: z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("invite"), email: memberEmail, rights }),
    z.strictObject({
      action: z.literal("update"),
      email: memberEmail,
      version: z.uuid(),
      rights,
    }),
    z.strictObject({
      action: z.enum(["revoke", "resend"]),
      email: memberEmail,
      version: z.uuid(),
    }),
  ]),
  adminTemplatePublish: z.strictObject({
    revision: z.string().regex(/^[a-f0-9]{64}$/),
    languages: z.array(siteLanguage).max(5).optional(),
  }),
  adminTemplateTranslate: z.strictObject({ language: siteLanguage }),
  adminTemplateListing: z.strictObject({ listed: z.boolean() }),
  adminTemplateTranslationSave: z.strictObject({
    language: siteLanguage,
    updatedAt: z.string().max(40),
    layers: z.record(layerId, translatedLayer),
    approved: z.boolean(),
    cover: z
      .strictObject({
        sha256: z.string().regex(/^[a-f0-9]{64}$/),
        base64: z
          .string()
          .max(2097152)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/),
      })
      .optional(),
  }),
  adminTemplateStart: z.strictObject({
    id: z.uuid(),
    name: clean,
    categoryId: z.uuid(),
    price: z.string().regex(/^(?:0|[1-9]\d{0,6})(?:\.\d{1,2})?$/),
    filename: z
      .string()
      .min(5)
      .max(180)
      .regex(/^[^/\\\x00-\x1f<>]+\.psd$/i),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    bytes: z.number().int().min(30).max(314572800),
  }),
  adminTemplateChunk: z.strictObject({
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    base64: z
      .string()
      .min(4)
      .max(699052)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }),
};
export const adminResponseSchemas = {
  adminOrders: z.strictObject({
    counts: z.strictObject({
      all: nonnegative,
      card: nonnegative,
      video: nonnegative,
    }),
    periods: z.strictObject({
      0: nonnegative,
      7: nonnegative,
      15: nonnegative,
      30: nonnegative,
      60: nonnegative,
      90: nonnegative,
    }),
    orders: z
      .array(
        z.strictObject({
          orderId: z.string(),
          receipt: z.string(),
          mode: orderMode,
          status: orderStatus,
          createdAt: orderTime,
          paidAt: orderTime.nullable(),
          name: z.string(),
          email: z.string(),
          phone: z.string(),
          subtotal: nonnegative,
          discount: nonnegative,
          tax: nonnegative,
          amount: nonnegative,
          captured: nonnegative,
          refunded: nonnegative,
          paymentId: z.string().nullable(),
          method: z.string().nullable(),
          items: z.array(orderItem),
        }),
      )
      .max(10),
  }),
  adminVideoChange: z.strictObject({
    id: videoId,
    parts: z.array(z.number().int()),
  }),
  adminVideos: z.strictObject({
    hasMore: z.boolean(),
    categories: z.array(z.strictObject({ id: videoId, name: z.string() })),
    drafts: z.array(
      z.strictObject({
        id: videoId,
        title: z.string(),
        code: z.string().nullable(),
        price: z.number().int(),
        state: z.string(),
        own: z.boolean(),
        error: z.string().nullable(),
        revision: z.number().int().nullable(),
        proof: videoId.nullable(),
        publication: videoId.nullable(),
        category: videoId.nullable(),
        published: z.boolean(),
        clipStart: z.number().int().nullable(),
        clipDuration: z.number().int().nullable(),
        clipPending: z.boolean(),
        placements: z.number().int(),
        count: z.number().int(),
        updated: z.string(),
      }),
    ),
  }),
  adminVideoDetail: z.strictObject({
    fps: z.number().int(),
    frames: z.number().int(),
    revision: z.number().int(),
    fields: z.array(
      z.strictObject({
        id: z.string(),
        label: z.string(),
        group: z.string(),
        type: z.string(),
        required: z.boolean(),
        sample: z.string(),
        value: z.string(),
      }),
    ),
    layers: z.array(
      z.strictObject({
        id: z.string(),
        field: z.string(),
        start: z.number().int(),
        override: z.boolean(),
        replacement: z.string().nullable(),
        resolved: z.string(),
      }),
    ),
  }),
  adminRoleChange: z.strictObject({
    delivery: z.enum(["none", "sent", "local", "restricted", "unavailable"]),
  }),
  adminSession: z.strictObject({ email: z.email() }),
  adminUpload: z.strictObject({
    id: z.uuid(),
    state: z.enum(["uploading", "complete", "deleting"]),
    parts: z.array(z.number().int().min(0).max(599)),
    productId: z.uuid().nullable(),
  }),
  adminTemplates: z.strictObject({
    pending: z
      .array(
        z.strictObject({
          id: z.uuid(),
          name: z.string(),
          state: z.enum(["uploading", "deleting"]),
          sha256: z.string().nullable(),
          filename: z.string(),
          unitAmount: z.number().int().positive(),
          categoryId: z.uuid(),
        }),
      )
      .max(3),
    templates: z
      .array(
        z.strictObject({
          id: z.uuid(),
          code: z.string(),
          name: z.string(),
          category: z.string(),
          unitAmount: z.number().int().positive(),
          filename: z.string(),
          bytes: z.number().int().positive(),
          createdAt: z.iso.datetime({ offset: true }),
          status: z.enum(["draft", "ready", "published", "archived"]),
          revision: z.string().nullable(),
          preparationError: z.string().nullable(),
          categorySlug: z.string(),
          designId: z.number().int().positive().nullable(),
          previewImage: z.string().nullable(),
        }),
      )
      .max(20),
    counts: z.strictObject({
      draft: z.number().int().min(0),
      ready: z.number().int().min(0),
      published: z.number().int().min(0),
      archived: z.number().int().min(0),
    }),
    categories: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
    page: z.number().int().min(1).max(10000),
    hasMore: z.boolean(),
  }),
  adminTemplateTranslations: z.strictObject({
    revision: z.string(),
    from: siteLanguage,
    occasion: z.string(),
    document: z.record(z.string(), z.unknown()),
    languages: z.record(z.string(), z.unknown()),
    jobs: z.record(z.string(), z.unknown()),
  }),
  adminTemplateTranslationStatus: z.strictObject({
    revision: z.string(),
    languages: z.record(z.string(), z.unknown()),
    jobs: z.record(z.string(), z.unknown()),
  }),
  adminTemplateTranslationJob: translationJob,
  adminTemplateTranslation: z.strictObject({
    language: siteLanguage,
    state: translationState,
  }),
  adminTemplatePart: z.strictObject({
    base64: z.string().max(699052),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  }),
};
