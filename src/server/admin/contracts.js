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
export const adminRequestSchemas = {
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
