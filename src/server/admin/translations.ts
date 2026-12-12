// Translations of a prepared (unpublished) template, one language at a time.
//
// A background job drafts each language (translation-jobs.ts); the admin
// reviews it in the review dialog, fixes what needs fixing and approves it
// with its card image. Drafts live with the upload, next to the prepared
// document, and belong to that document's revision: a re-prepared template
// starts again. Only approved languages are ever published, and every
// approval is recorded in admin_template_events.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Pool, PoolClient } from "pg";
import { BackendError } from "../environment";
import { digest, type TemplateStorage } from "./storage";
import {
  lineGroup,
  planLayer,
} from "../../features/personalization/template-translation.js";
import {
  SITE_LANGUAGES,
  TRANSLATION_FONTS,
  readingOrder,
  reviewLayers,
  translationFont,
} from "../../features/personalization/translation-review.js";

type Database = Pool | PoolClient;
type Layer = {
  id: string;
  type: string;
  label?: string;
  text?: string;
  font?: string;
  weight?: number;
  x: number;
  y: number;
};
type Doc = {
  language?: string;
  layers: Layer[];
  pages?: Doc[];
  [key: string]: unknown;
};
export type Actor = { id: string; email: string };
export type Row = {
  id: string;
  label: string;
  role: string;
  method: string;
  source: string;
  text: string | null;
  backTranslation: string;
  verdict: string;
  reason: string;
  flags: string[];
};
export type TranslatedLayer = {
  text: string;
  font: string;
  weight?: number;
  size?: number;
  psdBaseline?: number;
  psdInset?: number;
};
export type LanguageState = {
  base: string;
  rows: Row[];
  layers: Record<string, TranslatedLayer>;
  approved: boolean;
  approvedBy: Actor | null;
  approvedAt: string | null;
  cover: string | null;
  translatedAt: string;
  updatedAt: string;
};
type Asset = {
  sha256: string;
  bytes: number;
  mimeType: string;
  url: string;
  uploadId: string;
  storageScope: string;
};
export type Preparation = {
  revision: string;
  document: Doc;
  translations?: Record<string, LanguageState>;
  translationAssets?: Record<string, Asset>;
  [key: string]: unknown;
};
/** What a translator returns for the lines it was given, by layer id. */
export type TranslatedLines = Record<
  string,
  {
    text: string;
    backTranslation: string;
    verdict: string;
    reason: string;
    flags: string[];
  }
>;
export type Translator = (input: {
  from: string;
  to: string;
  occasion: string;
  lines: {
    id: string;
    label: string;
    role: string;
    group: string | null;
    text: string;
  }[];
  card: {
    id: string;
    label: string;
    group: string | null;
    text: string;
    translation?: string;
  }[];
  signal: AbortSignal;
}) => Promise<TranslatedLines>;

const COVER_MAX_BYTES = 1536 * 1024;

export async function loadPrepared(db: Database, id: string) {
  const row = (
    await db.query(
      `SELECT u.preparation,p.status,c.slug AS occasion
         FROM admin_template_uploads u
         JOIN products p ON p.id=u.product_id
         LEFT JOIN product_categories c ON c.id=u.category_id
        WHERE u.id=$1 AND u.state='complete'`,
      [id],
    )
  ).rows[0] as
    | {
        preparation: Preparation | null;
        status: string;
        occasion: string | null;
      }
    | undefined;
  if (!row?.preparation)
    throw new BackendError("Prepare this template before translating it.", 409);
  return {
    preparation: row.preparation,
    status: row.status,
    occasion: row.occasion || "wedding",
  };
}
const sourceLanguage = (doc: Doc) => doc.language || "ta";
export function targetLanguage(doc: Doc, language: unknown) {
  if (
    typeof language !== "string" ||
    !SITE_LANGUAGES.includes(language) ||
    language === sourceLanguage(doc)
  )
    throw new BackendError("Choose a language to translate into.", 400);
  return language;
}
function current(preparation: Preparation, language: string) {
  const state = preparation.translations?.[language];
  return state && state.base === preparation.revision ? state : null;
}
const languageName = (language: string) => language.toUpperCase();

/** Every translated language's review state for the current revision. */
export function languageStates(preparation: Preparation) {
  const from = sourceLanguage(preparation.document);
  return Object.fromEntries(
    SITE_LANGUAGES.filter((l) => l !== from).flatMap((l) => {
      const state = current(preparation, l);
      return state ? [[l, state]] : [];
    }),
  );
}

/**
 * Drafts one language: fixed rules where they apply, the translator for the
 * rest. Every line gets a row (what was done and how it was checked) and a
 * layer (the wording and font to render).
 */
export async function draftLanguage({
  preparation,
  to,
  occasion,
  translator,
  signal,
}: {
  preparation: Preparation;
  to: string;
  occasion: string;
  translator: Translator;
  signal: AbortSignal;
}): Promise<LanguageState> {
  const doc = preparation.document;
  const from = sourceLanguage(doc);
  const plans = readingOrder(doc).map((layer: Layer) => ({
    layer,
    plan: planLayer(layer, from, to),
  }));
  const card = plans.map(({ layer, plan }) => ({
    id: layer.id,
    label: layer.label || layer.id,
    group: lineGroup(layer.label),
    text: layer.text || "",
    ...(plan.text && plan.method !== "keep" ? { translation: plan.text } : {}),
  }));
  const lines = plans
    .filter(({ plan }) => plan.method === "ai")
    .map(({ layer, plan }) => ({
      id: layer.id,
      label: layer.label || layer.id,
      role: plan.role,
      group: lineGroup(layer.label),
      text: layer.text || "",
    }));
  const translated = lines.length
    ? await translator({ from, to, occasion, lines, card, signal })
    : {};
  const rows: Row[] = [];
  const layers: Record<string, TranslatedLayer> = {};
  for (const { layer, plan } of plans) {
    const result = plan.method === "ai" ? translated[layer.id] : undefined;
    const text: string | null = plan.text ?? result?.text ?? null;
    const flags = [...(result?.flags || [])];
    if (plan.method === "ai" && !result) flags.push("Not translated");
    if (plan.method === "verse")
      flags.push("Verse: type the approved verse for this language");
    rows.push({
      id: layer.id,
      label: layer.label || layer.id,
      role: plan.role,
      method: plan.method,
      source: layer.text || "",
      text,
      backTranslation: result?.backTranslation || "",
      verdict:
        plan.method === "ai"
          ? result?.verdict || "unchecked"
          : plan.method === "verse"
            ? "verse"
            : "rule",
      reason: result?.reason || "",
      flags,
    });
    layers[layer.id] = {
      text: text ?? layer.text ?? "",
      font:
        plan.method === "keep"
          ? layer.font || ""
          : translationFont(to, layer).name,
    };
  }
  const now = new Date().toISOString();
  return {
    base: preparation.revision,
    rows,
    layers,
    approved: false,
    approvedBy: null,
    approvedAt: null,
    cover: null,
    translatedAt: now,
    updatedAt: now,
  };
}

/**
 * Writes one language's state, only while the prepared revision is
 * unchanged and, when `expectedUpdatedAt` is given, nobody changed the
 * language in the meantime. Returns whether it was written.
 */
export async function storeLanguage(
  db: Database,
  {
    id,
    revision,
    language,
    state,
    asset,
    expectedUpdatedAt,
  }: {
    id: string;
    revision: string;
    language: string;
    state: LanguageState;
    asset?: Asset;
    expectedUpdatedAt?: string;
  },
) {
  const result = await db.query(
    `UPDATE admin_template_uploads
        SET preparation = preparation
          || jsonb_build_object('translations',
               coalesce(preparation->'translations','{}'::jsonb) || jsonb_build_object($3::text,$4::jsonb))
          || CASE WHEN $5::jsonb IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('translationAssets',
               coalesce(preparation->'translationAssets','{}'::jsonb) || $5::jsonb) END
      WHERE id=$1 AND state='complete' AND preparation->>'revision'=$2
        AND ($6::text IS NULL OR preparation#>>ARRAY['translations',$3::text,'updatedAt']=$6)`,
    [
      id,
      revision,
      language,
      JSON.stringify(state),
      asset ? JSON.stringify({ [asset.sha256]: asset }) : null,
      expectedUpdatedAt ?? null,
    ],
  );
  return result.rowCount === 1;
}

/** Appends to the template's audit trail. */
export async function recordEvent(
  db: Database,
  event: {
    id: string;
    language: string | null;
    action: "translated" | "approved" | "withdrawn" | "published";
    actor: string;
    revision: string;
    detail?: object;
  },
) {
  await db.query(
    "INSERT INTO admin_template_events(upload_id,language,action,actor,revision,detail) VALUES($1,$2,$3,$4,$5,$6)",
    [
      event.id,
      event.language,
      event.action,
      event.actor,
      event.revision,
      JSON.stringify(event.detail || {}),
    ],
  );
}

const isWebP = (bytes: Buffer) =>
  bytes.length > 12 &&
  bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
  bytes.subarray(8, 12).toString("ascii") === "WEBP" &&
  bytes.readUInt32LE(4) + 8 === bytes.length;

async function storeCover(
  storage: TemplateStorage,
  id: string,
  cover: { sha256: string; base64: string },
): Promise<Asset> {
  const bytes = Buffer.from(cover.base64, "base64");
  if (
    bytes.length > COVER_MAX_BYTES ||
    !isWebP(bytes) ||
    digest(bytes) !== cover.sha256
  )
    throw new BackendError("The card image could not be read.", 422);
  await storage.putDerived(id, cover.sha256, bytes);
  if (digest(await storage.readDerived(id, cover.sha256)) !== cover.sha256)
    throw new BackendError("The card image could not be stored.", 503);
  return {
    sha256: cover.sha256,
    bytes: bytes.length,
    mimeType: "image/webp",
    url: `/assets/admin-templates/${id}/${cover.sha256}.webp`,
    uploadId: id,
    storageScope: storage.scope,
  };
}

/**
 * Saves the admin's wording and fitted sizes for one language. Approval is
 * refused while any line breaks a rule, and needs the language's card
 * image. `updatedAt` is the version the admin edited: saving over a newer
 * version (another admin, another tab) is refused instead of overwriting it.
 */
export async function saveTranslation(
  pool: Pool,
  storage: TemplateStorage,
  id: string,
  actor: Actor,
  body: {
    language: string;
    updatedAt: string;
    layers: Record<string, TranslatedLayer>;
    approved: boolean;
    cover?: { sha256: string; base64: string };
  },
) {
  const { preparation, status } = await loadPrepared(pool, id);
  if (status !== "draft")
    throw new BackendError("Only unpublished templates can be changed.", 409);
  const doc = preparation.document;
  const language = targetLanguage(doc, body.language);
  const state = current(preparation, language);
  if (!state)
    throw new BackendError("Translate this language before saving it.", 409);
  const changed = () =>
    new BackendError(
      `${languageName(language)} was changed elsewhere. Close and reopen the review to see the latest version.`,
      409,
    );
  if (state.updatedAt !== body.updatedAt) throw changed();
  const { errors, issues, ...cleaned } = reviewLayers({
    doc,
    language,
    rows: state.rows,
    layers: body.layers,
  });
  if (errors.length) throw new BackendError(errors[0], 422);
  if (body.approved && issues.length)
    throw new BackendError(
      `Fix ${issues.length === 1 ? "this line" : `these ${issues.length} lines`} before approving: ${issues.slice(0, 3).join(" · ")}`,
      422,
    );
  if (body.approved && !body.cover)
    throw new BackendError("The card image for this language is missing.", 400);
  const asset = body.approved
    ? await storeCover(storage, id, body.cover!)
    : undefined;
  const now = new Date().toISOString();
  const next: LanguageState = {
    ...state,
    layers: cleaned.layers as Record<string, TranslatedLayer>,
    approved: body.approved,
    approvedBy: body.approved ? actor : null,
    approvedAt: body.approved ? now : null,
    cover: asset?.url ?? null,
    updatedAt: now,
  };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const running = await client.query(
      "SELECT 1 FROM admin_translation_jobs WHERE upload_id=$1 AND language=$2 AND state IN ('queued','running')",
      [id, language],
    );
    if (running.rowCount)
      throw new BackendError(
        `${languageName(language)} is being translated again. Wait for it to finish.`,
        409,
      );
    const stored = await storeLanguage(client, {
      id,
      revision: preparation.revision,
      language,
      state: next,
      asset,
      expectedUpdatedAt: body.updatedAt,
    });
    if (!stored) throw changed();
    if (body.approved !== state.approved)
      await recordEvent(client, {
        id,
        language,
        action: body.approved ? "approved" : "withdrawn",
        actor: actor.id,
        revision: preparation.revision,
        detail: body.approved ? { cover: next.cover } : {},
      });
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  return { language, state: next };
}

async function fontSource(
  font: { file: string; sha256: string; bytes: number },
  origin: string,
) {
  const path = `/assets/fonts/${font.file}.woff2`;
  const valid = (bytes: Buffer | null): bytes is Buffer =>
    !!bytes &&
    bytes.length === font.bytes &&
    createHash("sha256").update(bytes).digest("hex") === font.sha256;
  // The deployed file first, then the site's own copy when the server does
  // not carry its public folder. Either way the checksum must match.
  let bytes = await readFile(resolve("public" + path)).catch(() => null);
  if (!valid(bytes)) {
    const response = await fetch(new URL(path, origin), {
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    bytes = response.ok ? Buffer.from(await response.arrayBuffer()) : null;
  }
  if (!valid(bytes)) throw Error("Translation font unavailable or altered");
  return "data:font/woff2;base64," + bytes.toString("base64");
}

/**
 * The approved languages merged into the prepared document, checked again
 * on the server. Throws when a requested language is not approved for this
 * exact revision or breaks a rule.
 */
export async function approvedTranslations(
  preparation: Preparation,
  requested: string[],
  origin: string,
) {
  const doc = preparation.document;
  const from = sourceLanguage(doc);
  const languages = SITE_LANGUAGES.filter(
    (l) => l !== from && requested.includes(l),
  );
  const translations: Record<
    string,
    { layers: Record<string, TranslatedLayer> }
  > = {};
  const languageImages: Record<string, string> = {};
  const covers: Record<string, Asset> = {};
  const fonts: { name: string; src: string }[] = [];
  const approvals: Record<string, Actor | null> = {};
  for (const language of languages) {
    const state = current(preparation, language);
    const name = languageName(language);
    if (!state?.approved || !state.cover)
      throw new BackendError(
        `${name} is not approved for this version. Review it again.`,
        409,
      );
    const { errors, issues, ...cleaned } = reviewLayers({
      doc,
      language,
      rows: state.rows,
      layers: state.layers,
    });
    if (errors.length || issues.length)
      throw new BackendError(`${name}: ${[...errors, ...issues][0]}`, 409);
    const hash = state.cover.match(/\/([a-f0-9]{64})\.webp$/)?.[1] || "";
    const asset = preparation.translationAssets?.[hash];
    if (!asset || asset.url !== state.cover)
      throw new BackendError(`${name} card image is missing.`, 409);
    translations[language] = {
      layers: cleaned.layers as Record<string, TranslatedLayer>,
    };
    languageImages[language] = state.cover;
    covers[hash] = asset;
    approvals[language] = state.approvedBy;
    const faces = TRANSLATION_FONTS[language as keyof typeof TRANSLATION_FONTS];
    for (const face of Object.values(faces))
      fonts.push({ name: face.name, src: await fontSource(face, origin) });
  }
  return {
    from,
    languages,
    translations,
    languageImages,
    covers,
    fonts,
    approvals,
  };
}
