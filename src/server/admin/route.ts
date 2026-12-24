import { contentSecurityPolicy } from "../content-security.js";
import { loadPrepared, languageStates, saveTranslation } from "./translations";
import { latestJobs, requestTranslation } from "./translation-jobs";
import {
  prepareTemplate,
  publishTemplate,
  templatePreview,
} from "./publication";
import { adminRequestSchemas } from "./contracts.js";
import { BackendError } from "../environment";
import { z } from "zod";
import { requireAdmin } from "./authorization";
import { requireScanner } from "./source-verification";
import { templateStorage } from "./storage";
import {
  startTemplate,
  listTemplates,
  putTemplatePart,
  completeTemplate,
  readTemplatePart,
  discardTemplate,
  deleteTemplate,
  listTemplate,
} from "./templates";
import { apiError, readJSON, requireOrigin } from "../http";
import { contractJSON } from "../api/contracts.js";
import { limitOperation } from "../request-limits";

type Context = { params: Promise<{ id: string; part?: string }> };
// Every new action must explicitly declare its minimum capability.
const required = {
  session: "read",
  list: "read",
  start: "upload",
  put: "upload",
  complete: "upload",
  discard: "upload",
  prepare: "upload",
  preview: "preview",
  translations: "preview",
  "translation-status": "preview",
  translate: "review",
  translation: "review",
  publish: "publish",
  read: "owner",
  delete: "owner",
  listing: "owner",
} as const;

export async function adminRoute(
  action: keyof typeof required,
  request: Request,
  context?: Context,
) {
  let storage: ReturnType<typeof templateStorage> | undefined;
  try {
    const { user, pool, config } = await requireAdmin(
      request.headers,
      required[action],
    );
    const writing = [
      "start",
      "put",
      "complete",
      "delete",
      "discard",
      "listing",
      "prepare",
      "publish",
      "translate",
      "translation",
    ].includes(action);
    if (writing) requireOrigin(request, config);
    await limitOperation(
      pool,
      config,
      writing ? "admin:write" : "admin:read",
      user.id,
    );
    if (action === "session")
      return contractJSON("adminSession", { email: user.email });
    if (action === "list")
      return contractJSON(
        "adminTemplates",
        await listTemplates(pool, new URL(request.url).searchParams, user.id),
      );
    storage = templateStorage(config);
    if (action === "start") {
      await requireScanner();
      return contractJSON(
        "adminUpload",
        await startTemplate(pool, user.id, storage, await readJSON(request)),
      );
    }
    const { id, part } = await context!.params;
    const actor = { id: user.id, email: user.email };
    if (!z.uuid().safeParse(id).success)
      throw new BackendError("Template not found.", 404);
    if (action === "listing") {
      const body = adminRequestSchemas.adminTemplateListing.safeParse(
        await readJSON(request),
      );
      if (!body.success)
        throw new BackendError("Choose whether to list the template.", 400);
      return contractJSON(
        "auth",
        await listTemplate(pool, id, user.id, body.data.listed),
      );
    }
    if (action === "prepare") {
      await limitOperation(pool, config, "admin:prepare", user.id);
      return contractJSON("auth", await prepareTemplate(pool, storage, id));
    }
    if (action === "publish") {
      const body = adminRequestSchemas.adminTemplatePublish.safeParse(
        await readJSON(request),
      );
      if (!body.success)
        throw new BackendError(
          "Review the prepared template before publishing.",
          400,
        );
      return contractJSON(
        "auth",
        await publishTemplate(
          pool,
          id,
          body.data.revision,
          body.data.languages,
          config.origin,
          actor,
        ),
      );
    }
    if (action === "translations" || action === "translation-status") {
      const { preparation, occasion } = await loadPrepared(pool, id);
      const status = {
        revision: preparation.revision,
        languages: languageStates(preparation),
        jobs: await latestJobs(pool, id),
      };
      return action === "translations"
        ? contractJSON("adminTemplateTranslations", {
            ...status,
            from: preparation.document.language || "ta",
            occasion,
            document: preparation.document,
          })
        : contractJSON("adminTemplateTranslationStatus", status);
    }
    if (action === "translate") {
      await limitOperation(pool, config, "admin:translate", user.id);
      const body = adminRequestSchemas.adminTemplateTranslate.safeParse(
        await readJSON(request),
      );
      if (!body.success)
        throw new BackendError("Choose a language to translate into.", 400);
      return contractJSON(
        "adminTemplateTranslationJob",
        await requestTranslation(pool, id, body.data.language, actor),
      );
    }
    if (action === "translation") {
      const body = adminRequestSchemas.adminTemplateTranslationSave.safeParse(
        await readJSON(request, 2200000),
      );
      if (!body.success)
        throw new BackendError("The translation could not be saved.", 400);
      return contractJSON(
        "adminTemplateTranslation",
        await saveTranslation(pool, storage, id, actor, body.data),
      );
    }
    if (action === "preview")
      return new Response(await templatePreview(pool, id), {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "SAMEORIGIN",
          "Content-Security-Policy": contentSecurityPolicy({
            storageProject:
              process.env[
                `${config.environment.toUpperCase()}_SUPABASE_PROJECT_REF`
              ] || "",
          }).replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
        },
      });
    const number = part && /^(0|[1-9]\d{0,2})$/.test(part) ? Number(part) : -1;
    if (action === "put")
      return contractJSON(
        "adminUpload",
        await putTemplatePart(
          pool,
          user.id,
          storage,
          id,
          number,
          await readJSON(request, 701000),
        ),
      );
    if (action === "complete") {
      await limitOperation(pool, config, "admin:verify", user.id);
      return contractJSON(
        "adminUpload",
        await completeTemplate(pool, user.id, storage, id),
      );
    }
    if (action === "read")
      return contractJSON(
        "adminTemplatePart",
        await readTemplatePart(pool, storage, id, number),
      );
    if (action === "delete")
      return contractJSON(
        "auth",
        await deleteTemplate(pool, storage, id, user.id),
      );
    return contractJSON(
      "auth",
      await discardTemplate(pool, user.id, storage, id),
    );
  } catch (error) {
    return apiError(error);
  } finally {
    storage?.close();
  }
}
