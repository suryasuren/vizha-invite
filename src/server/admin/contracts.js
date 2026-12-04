import { z } from "zod";
const clean = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[^\x00-\x1f<>]+$/);
export const adminRequestSchemas = {
  adminTemplatePublish: z.strictObject({
    revision: z.string().regex(/^[a-f0-9]{64}$/),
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
          status: z.enum(["draft", "ready", "published"]),
          revision: z.string().nullable(),
          preparationError: z.string().nullable(),
          categorySlug: z.string(),
          designId: z.number().int().positive().nullable(),
          previewImage: z.string().nullable(),
        }),
      )
      .max(20),
    categories: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
    page: z.number().int().min(1).max(10000),
    hasMore: z.boolean(),
  }),
  adminTemplatePart: z.strictObject({
    base64: z.string().max(699052),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  }),
};
