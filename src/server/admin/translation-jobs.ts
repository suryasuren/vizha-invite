// Background translation jobs.
//
// Translating one language takes one to three minutes of AI calls, too long
// for a request: the admin's request queues a job and returns at once, and
// the review dialog follows its progress. The server works the queue right
// away; the scheduler sweeps it every minute, so a job whose server stopped
// is picked up again once its lease ends.
//
// Guarantees:
//  - at most one queued or running job per template language (a unique
//    index): a repeated request returns the job already under way;
//  - a job is worked by one worker at a time (lease + SKIP LOCKED), and a
//    worker that lost its lease cannot write its result;
//  - temporary failures retry with backoff, up to three attempts; failures
//    that cannot succeed by repeating (no credits, refused key, template
//    changed) stop at once with a message for the admin;
//  - a daily limit caps spending; each job records its AI usage.
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { BackendError } from "../environment";
import { assertDatabaseSchema } from "../database/schema";
import {
  translateWithCheck,
  translationModel,
  TranslationServiceError,
} from "../translation/ai-translate.mjs";
import {
  draftLanguage,
  loadPrepared,
  recordEvent,
  storeLanguage,
  targetLanguage,
  type Actor,
  type TranslatedLines,
  type Translator,
} from "./translations";

const MAX_ATTEMPTS = 3;
const JOB_DEADLINE_MS = 8 * 60_000;
const LEASE = "10 minutes";
const CONCURRENCY = 5;
const DEFAULT_DAILY_LIMIT = 100;

type JobRow = {
  id: string;
  upload_id: string;
  language: string;
  base_revision: string;
  requested_by: string;
  state: "queued" | "running" | "done" | "failed";
  attempts: number;
  error: string | null;
  created_at: Date;
  started_at: Date | null;
  finished_at: Date | null;
};
type JobView = {
  id: string;
  language: string;
  state: JobRow["state"];
  attempts: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
};
const view = (job: JobRow): JobView => ({
  id: job.id,
  language: job.language,
  state: job.state,
  attempts: job.attempts,
  error: job.error,
  createdAt: job.created_at.toISOString(),
  finishedAt: job.finished_at?.toISOString() ?? null,
});

/** A failure that repeating the job cannot fix. */
class FinalError extends Error {}

/** The OpenAI translator, with its meaning checks and repair rounds. */
function aiTranslator(apiKey: string, usage: Usage): Translator {
  return async ({ from, to, occasion, lines, card, signal }) =>
    (
      await translateWithCheck({
        apiKey,
        from,
        to,
        lines,
        card,
        occasion,
        signal,
        usage,
        model: translationModel(),
      })
    ).lines as TranslatedLines;
}
/**
 * A deterministic stand-in for the AI in isolated backend and browser
 * tests: every word becomes one word of the target script, numbers and line
 * breaks stay. Never used outside a test run on a local test database.
 */
const TEST_WORDS: Record<string, string> = {
  en: "Invitation",
  hi: "निमंत्रण",
  kn: "ಆಮಂತ್ರಣ",
  te: "ఆహ్వానం",
  ml: "ക്ഷണം",
  ta: "அழைப்பு",
};
const testTranslator: Translator = async ({ to, lines }) =>
  Object.fromEntries(
    lines.map((line) => [
      line.id,
      {
        text: line.text.replace(/[^\d\s.,:–-]+/gu, TEST_WORDS[to]),
        backTranslation: "Invitation",
        verdict: "match",
        reason: "Test translation.",
        flags: [],
      },
    ]),
  );
const testing = (env = process.env) =>
  env.VIZHA_BACKEND_TEST === "true" && env.VIZHA_TEST_TRANSLATOR === "true";

export type Usage = {
  requests: number;
  inputTokens: number;
  outputTokens: number;
};
function defaultTranslator(usage: Usage): Translator {
  if (testing()) return testTranslator;
  const apiKey = process.env.OPENAI_API_KEY || "";
  if (!apiKey.startsWith("sk-"))
    throw new FinalError(
      "Translation is not configured on this server (OPENAI_API_KEY).",
    );
  return aiTranslator(apiKey, usage);
}

/**
 * Queues one language of a prepared template for translation and, unless
 * `start` is false (tests drive the queue themselves), starts working it.
 */
export async function requestTranslation(
  pool: Pool,
  id: string,
  language: unknown,
  actor: Actor,
  { start = true } = {},
) {
  await assertDatabaseSchema(pool);
  const { preparation, status } = await loadPrepared(pool, id);
  if (status !== "draft")
    throw new BackendError(
      "Only unpublished templates can be translated.",
      409,
    );
  const to = targetLanguage(preparation.document, language);
  if (!testing() && !(process.env.OPENAI_API_KEY || "").startsWith("sk-"))
    throw new BackendError(
      "Translation is not configured on this server (OPENAI_API_KEY).",
      503,
    );
  const limit =
    Number(process.env.TRANSLATION_DAILY_JOB_LIMIT) || DEFAULT_DAILY_LIMIT;
  const today = Number(
    (
      await pool.query(
        "SELECT count(*) AS n FROM admin_translation_jobs WHERE created_at > now() - interval '24 hours'",
      )
    ).rows[0].n,
  );
  const inserted = (
    await pool.query<JobRow>(
      `INSERT INTO admin_translation_jobs(id,upload_id,language,base_revision,requested_by)
       SELECT $1,$2,$3,$4,$5 WHERE $6::boolean
       ON CONFLICT (upload_id,language) WHERE state IN ('queued','running') DO NOTHING
       RETURNING *`,
      [randomUUID(), id, to, preparation.revision, actor.id, today < limit],
    )
  ).rows[0];
  const job =
    inserted ??
    (
      await pool.query<JobRow>(
        "SELECT * FROM admin_translation_jobs WHERE upload_id=$1 AND language=$2 AND state IN ('queued','running')",
        [id, to],
      )
    ).rows[0];
  if (!job)
    throw new BackendError(
      `The daily limit of ${limit} translations is reached. Try again tomorrow.`,
      429,
    );
  if (start) kickTranslationJobs(pool);
  return view(job);
}

/** The latest job of each language of a template. */
export async function latestJobs(pool: Pool, id: string) {
  const { rows } = await pool.query<JobRow>(
    "SELECT DISTINCT ON (language) * FROM admin_translation_jobs WHERE upload_id=$1 ORDER BY language, created_at DESC",
    [id],
  );
  return Object.fromEntries(rows.map((job) => [job.language, view(job)]));
}

async function claim(pool: Pool) {
  // A job whose worker died with all attempts used is given up.
  await pool.query(
    `UPDATE admin_translation_jobs
        SET state='failed', lease_until=NULL, finished_at=now(),
            error='The translation stopped unexpectedly. Translate again.'
      WHERE state='running' AND lease_until < now() AND attempts >= $1`,
    [MAX_ATTEMPTS],
  );
  return (
    await pool.query<JobRow>(
      `UPDATE admin_translation_jobs j
          SET state='running', attempts=j.attempts+1, lease_until=now() + $2::interval,
              started_at=coalesce(j.started_at, now())
        WHERE j.id = (
          SELECT id FROM admin_translation_jobs
           WHERE attempts < $1
             AND ((state='queued' AND available_at <= now())
               OR (state='running' AND lease_until < now()))
           ORDER BY available_at
           FOR UPDATE SKIP LOCKED
           LIMIT 1)
        RETURNING *`,
      [MAX_ATTEMPTS, LEASE],
    )
  ).rows[0];
}

const publicMessage = (error: unknown) =>
  error instanceof TranslationServiceError
    ? error.outOfCredit
      ? "The OpenAI account has no credits left. Add credits in the OpenAI billing settings, then translate again."
      : error.status === 401 || error.status === 403
        ? "The OpenAI key was refused. Check OPENAI_API_KEY on this server."
        : "The translation service did not respond. It will be tried again."
    : error instanceof FinalError
      ? error.message
      : "The translation failed. It will be tried again.";

/** Chooses the translator for one job; tests pass their own. */
export type TranslatorFactory = (usage: Usage) => Translator;

async function work(pool: Pool, job: JobRow, translatorFor: TranslatorFactory) {
  const started = Date.now();
  const usage: Usage = { requests: 0, inputTokens: 0, outputTokens: 0 };
  const owned = "id=$1 AND state='running' AND attempts=$2";
  try {
    const { preparation, status, occasion } = await loadPrepared(
      pool,
      job.upload_id,
    );
    if (status !== "draft" || preparation.revision !== job.base_revision)
      throw new FinalError(
        "The template changed after this translation was requested. Translate again.",
      );
    const state = await draftLanguage({
      preparation,
      to: job.language,
      occasion,
      translator: translatorFor(usage),
      signal: AbortSignal.timeout(JOB_DEADLINE_MS),
    });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const finished = await client.query(
        `UPDATE admin_translation_jobs SET state='done', lease_until=NULL, finished_at=now(), error=NULL, usage=$3 WHERE ${owned}`,
        [job.id, job.attempts, JSON.stringify(usage)],
      );
      // Another worker took the job over: its result wins.
      if (finished.rowCount !== 1) {
        await client.query("ROLLBACK");
        return;
      }
      if (
        !(await storeLanguage(client, {
          id: job.upload_id,
          revision: job.base_revision,
          language: job.language,
          state,
        }))
      )
        throw new FinalError(
          "The template changed while it was being translated. Translate again.",
        );
      await recordEvent(client, {
        id: job.upload_id,
        language: job.language,
        action: "translated",
        actor: job.requested_by,
        revision: job.base_revision,
        detail: { job: job.id, usage },
      });
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
    log(job, "done", started, usage);
  } catch (error) {
    const final =
      error instanceof FinalError ||
      (error instanceof TranslationServiceError && !error.retryable) ||
      job.attempts >= MAX_ATTEMPTS;
    const message = final
      ? publicMessage(error).replace(" It will be tried again.", "")
      : publicMessage(error);
    await pool.query(
      final
        ? `UPDATE admin_translation_jobs SET state='failed', lease_until=NULL, finished_at=now(), error=$3, usage=$4 WHERE ${owned}`
        : `UPDATE admin_translation_jobs SET state='queued', lease_until=NULL, error=$3, usage=$4,
             available_at=now() + make_interval(secs => 30 * power(2, attempts - 1)) WHERE ${owned}`,
      [job.id, job.attempts, message, JSON.stringify(usage)],
    );
    log(job, final ? "failed" : "retrying", started, usage, error);
  }
}

function log(
  job: JobRow,
  outcome: string,
  started: number,
  usage: Usage,
  error?: unknown,
) {
  const line = JSON.stringify({
    event: "admin.translation.job",
    job: job.id,
    language: job.language,
    attempt: job.attempts,
    outcome,
    durationMs: Date.now() - started,
    ...usage,
    ...(error
      ? {
          failure:
            error instanceof TranslationServiceError
              ? `SERVICE_${error.status}`
              : error instanceof FinalError
                ? "FINAL"
                : "UNEXPECTED",
        }
      : {}),
  });
  if (error) console.error(line);
  else console.log(line);
}

const state = globalThis as typeof globalThis & {
  vizhaTranslationWorkers?: number;
};
/**
 * Works the queue until it is empty, with up to five jobs at a time in this
 * server. Resolves when this call's workers stop.
 */
export async function runTranslationJobs(
  pool: Pool,
  translatorFor: TranslatorFactory = defaultTranslator,
) {
  const workers: Promise<void>[] = [];
  while ((state.vizhaTranslationWorkers || 0) < CONCURRENCY) {
    state.vizhaTranslationWorkers = (state.vizhaTranslationWorkers || 0) + 1;
    workers.push(
      (async () => {
        try {
          for (let job = await claim(pool); job; job = await claim(pool))
            await work(pool, job, translatorFor);
        } finally {
          state.vizhaTranslationWorkers! -= 1;
        }
      })(),
    );
  }
  await Promise.all(workers);
}
/** Starts working the queue without waiting for it. */
function kickTranslationJobs(pool: Pool) {
  runTranslationJobs(pool).catch((error) =>
    console.error(
      JSON.stringify({
        event: "admin.translation.worker",
        failure: error instanceof Error ? error.name : "UNKNOWN",
      }),
    ),
  );
}
