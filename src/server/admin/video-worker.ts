import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, open, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import type { Pool } from "pg";
import { VIDEO_PART } from "../../features/admin/video-contracts";
import { videoOrderInput } from "../commerce/video-wording";
import { transaction } from "../database/pool";
import { digest, type TemplateStorage } from "./storage";
import { startupHashes } from "./video-media";
import { adminResponseSchemas } from "./contracts.js";

class Rejected extends Error {}
async function runRenderer(
  dir: string,
  mode: "both" | "live" | "proof" | "sample" | "clip" | "order" | "check",
  signal?: AbortSignal,
) {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "production",
    PATH: process.env.PATH,
    LANG: "C",
    LC_ALL: "C",
    PYTHONDONTWRITEBYTECODE: "1",
    PYTHONNOUSERSITE: "1",
    PYTHONPATH: resolve(".local/video-tools"),
    CLAMAV_DATABASE_DIR:
      process.env.ADMIN_CLAMAV_DATABASE || resolve(".local/clamav"),
    OMP_NUM_THREADS: "1",
    OPENBLAS_NUM_THREADS: "1",
    HOME: dir,
    TMPDIR: dir,
  };
  await new Promise<void>((ok, fail) => {
    signal?.throwIfAborted();
    const child = spawn(
      process.env.VIDEO_PYTHON || "python3",
      [resolve("scripts/video/process.py"), dir, mode],
      { env, cwd: dir, stdio: "ignore", detached: true },
    );
    const terminate = () => {
      if (child.pid)
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          /* already exited */
        }
    };
    signal?.addEventListener("abort", terminate, { once: true });
    const deadline = setTimeout(
      terminate,
      mode === "check" ? 60000 : mode === "order" ? 720000 : 1200000,
    );
    child.once("error", fail);
    child.once("close", (code) => {
      clearTimeout(deadline);
      signal?.removeEventListener("abort", terminate);
      if (code === 0) ok();
      else fail(Error("Video processor unavailable"));
    });
  });
  const report = JSON.parse(await readFile(join(dir, "result.json"), "utf8"));
  if (report.error) throw new Rejected(report.error);
  if (mode === "check") return report;
  if (mode !== "live" && mode !== "clip" && mode !== "order")
    adminResponseSchemas.adminVideoDetail.parse(report.form);
  return report;
}
export async function checkVideoRuntime(signal?: AbortSignal) {
  const dir = await mkdtemp(join(tmpdir(), "vizha-video-check-"));
  try {
    const report = await runRenderer(dir, "check", signal);
    if (!report.ready) throw Error("Video tooling unavailable.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function saveProof(
  file: string,
  store: TemplateStorage,
  id: string,
  derived = false,
) {
  const proof = await open(file, "r");
  try {
    const size = (await proof.stat()).size;
    if (size < 30 || size > 512 * 1024 ** 2)
      throw new Rejected("Preview exceeds the 512 MiB limit.");
    const hashes = [];
    let startup: string[] | undefined;
    for (let offset = 0; offset < size; offset += VIDEO_PART) {
      const bytes = Buffer.alloc(Math.min(size - offset, VIDEO_PART));
      if (
        (await proof.read(bytes, 0, bytes.length, offset)).bytesRead !==
        bytes.length
      )
        throw Error("Incomplete preview");
      const hash = digest(bytes);
      if (derived && offset === 0) startup = startupHashes(bytes);
      // Keep sample parts under the proof so retiring a proof removes both copies.
      if (derived) await store.putDerived(id, hash, bytes, "video-part");
      else await store.put(id, hashes.length, bytes);
      hashes.push(hash);
    }
    return { size, hashes, startup };
  } finally {
    await proof.close();
  }
}

type ClipSelection = { start: number; duration: number };

async function saveClip(
  dir: string,
  store: TemplateStorage,
  proof: string,
  selection: ClipSelection,
) {
  const file = await saveProof(join(dir, "clip.mp4"), store, proof, true);
  return { ...file, ...selection };
}

async function cutSample(
  store: TemplateStorage,
  proof: string,
  sample: { size: number; hashes: string[] },
  selection?: ClipSelection,
) {
  const dir = await mkdtemp(join(tmpdir(), "vizha-clip-"));
  try {
    const file = await open(join(dir, "sample.mp4"), "wx", 0o600);
    try {
      for (let i = 0; i < sample.hashes.length; i += 3) {
        const hashes = sample.hashes.slice(i, i + 3);
        const parts = await Promise.all(
          hashes.map((hash) => store.readDerived(proof, hash)),
        );
        for (const [j, part] of parts.entries()) {
          if (digest(part) !== hashes[j]) throw Error("Invalid sample part");
          await file.writeFile(part);
        }
      }
      if ((await file.stat()).size !== sample.size)
        throw Error("Incomplete sample");
    } finally {
      await file.close();
    }
    await writeFile(
      join(dir, "request.json"),
      JSON.stringify(selection ?? {}),
      { mode: 0o600 },
    );
    const result = await runRenderer(dir, "clip");
    if (
      !result.selection ||
      (selection && !isDeepStrictEqual(selection, result.selection))
    )
      throw new Rejected("Choose 5 to 10 seconds within the sample.");
    return await saveClip(dir, store, proof, result.selection);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Keep the current clip available while the worker renders its replacement.
// A matching lease and proof are required to install the result.
export async function processClip(pool: Pool, store: TemplateStorage) {
  const token = randomUUID();
  const job = (
    await pool.query(
      `UPDATE admin_video_drafts SET requested=jsonb_set(requested,'{token}',to_jsonb($2::text)),
       available_at=now()+interval '30 minutes',attempts=attempts+1
     WHERE id=(SELECT id FROM admin_video_drafts WHERE storage_scope=$1 AND state='ready'
       AND requested->>'kind'='clip' AND available_at<=now()
       ORDER BY available_at FOR UPDATE SKIP LOCKED LIMIT 1)
     RETURNING id,proof_id,metadata->'sample' AS film,requested,attempts`,
      [store.scope, token],
    )
  ).rows[0];
  if (!job) return false;
  const { start, duration, actor } = job.requested;
  const guard =
    "WHERE id=$1 AND proof_id=$2 AND state='ready' AND requested->>'token'=$3";
  try {
    if (job.attempts > 3) throw new Rejected("Clip processing expired.");
    const clip = await cutSample(store, job.proof_id, job.film, {
      start,
      duration,
    });
    await pool.query(
      `UPDATE admin_video_drafts SET metadata=jsonb_set(metadata,'{clip}',$4),
      requested=NULL,error=NULL,attempts=0,updated_at=now() ${guard}`,
      [job.id, job.proof_id, token, { ...clip, actor }],
    );
  } catch (error) {
    const retry = !(error instanceof Rejected) && job.attempts < 3;
    await pool.query(
      `UPDATE admin_video_drafts SET requested=CASE WHEN $4 THEN requested ELSE NULL END,
      available_at=now()+interval '1 minute'*attempts,error=$5,updated_at=now() ${guard}`,
      [
        job.id,
        job.proof_id,
        token,
        retry,
        retry
          ? null
          : "Could not prepare the card clip. Choose the clip again.",
      ],
    );
  }
  return true;
}

// Older approvals have only a watermarked proof. Match the original wording
// and cover, then attach the new rendition only while that approval is live.
export async function prepareSample(
  pool: Pool,
  store: TemplateStorage,
  publication: string,
) {
  const job = (
    await pool.query(
      `SELECT d.*,p.cover_sha256 FROM admin_video_drafts d
     JOIN admin_video_publications p ON p.draft_id=d.id AND p.proof_id=d.proof_id
       AND p.storage_scope=d.storage_scope AND p.template_key=d.template_key
     WHERE p.id=$1 AND d.storage_scope=$2 AND d.state='ready'
       AND p.published_at IS NOT NULL AND p.withdrawn_at IS NULL AND p.rights_confirmed`,
      [publication, store.scope],
    )
  ).rows[0];
  if (!job) throw Error("Choose a current publication in this environment.");
  if (job.metadata.sample) {
    if (job.metadata.clip) return;
    const clip = await cutSample(store, job.proof_id, job.metadata.sample);
    const saved = await pool.query(
      `UPDATE admin_video_drafts d SET metadata=jsonb_set(metadata,'{clip}',$4::jsonb)
       FROM admin_video_publications p WHERE d.id=$1 AND d.storage_scope=$2 AND d.proof_id=$3
       AND d.state='ready' AND NOT (d.metadata ? 'clip') AND d.requested IS NULL
       AND p.id=$5 AND p.draft_id=d.id AND p.proof_id=d.proof_id AND p.withdrawn_at IS NULL`,
      [job.id, store.scope, job.proof_id, clip, publication],
    );
    if (!saved.rowCount) throw Error("Publication changed during preparation.");
    return;
  }
  const form = adminResponseSchemas.adminVideoDetail.parse(job.metadata.form);
  const dir = await mkdtemp(join(tmpdir(), "vizha-sample-"));
  try {
    const cover = await store.readDerived(job.proof_id, job.cover_sha256);
    if (digest(cover) !== job.cover_sha256)
      throw Error("Invalid approved cover");
    await writeFile(join(dir, "approved.webp"), cover, { mode: 0o600 });
    await downloadSource(dir, store, job);
    await writeFile(
      join(dir, "request.json"),
      JSON.stringify({
        values: Object.fromEntries(form.fields.map((f) => [f.id, f.value])),
        overrides: Object.fromEntries(
          form.layers
            .filter((l) => l.replacement !== null)
            .map((l) => [l.id, l.replacement]),
        ),
      }),
      { mode: 0o600 },
    );
    const report = await runRenderer(dir, "sample");
    if (
      report.key !== job.template_key ||
      !isDeepStrictEqual(report.form, job.metadata.form)
    )
      throw Error("Rendered text does not match the approved proof.");
    const film = await saveProof(
      join(dir, "sample.mp4"),
      store,
      job.proof_id,
      true,
    );
    if (!report.selection)
      throw new Rejected("The film must be at least five seconds long.");
    const clip = await saveClip(dir, store, job.proof_id, report.selection);
    const poster = await readFile(join(dir, "cover.webp"));
    const hash = digest(poster);
    await store.putDerived(job.proof_id, hash, poster);
    const result = await pool.query(
      `UPDATE admin_video_drafts d SET metadata=jsonb_set(jsonb_set(metadata,'{sample}',$4::jsonb),'{clip}',$7::jsonb)
       FROM admin_video_publications p WHERE d.id=$1 AND d.storage_scope=$2 AND d.proof_id=$3
       AND d.state='ready' AND NOT (d.metadata ? 'sample')
       AND p.id=$5 AND p.draft_id=d.id AND p.proof_id=d.proof_id AND p.cover_sha256=$6
       AND p.published_at IS NOT NULL AND p.withdrawn_at IS NULL AND p.rights_confirmed`,
      [
        job.id,
        store.scope,
        job.proof_id,
        { ...film, publication, cover: hash },
        publication,
        job.cover_sha256,
        clip,
      ],
    );
    if (!result.rowCount)
      throw Error("Publication changed during preparation.");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function downloadSource(
  dir: string,
  store: TemplateStorage,
  job: {
    id: string;
    bytes: string;
    parts: Record<string, string>;
    source_sha256: string;
  },
  signal?: AbortSignal,
) {
  const id = job.id;
  const source = await open(join(dir, "source.zip"), "wx", 0o600);
  const hash = createHash("sha256");
  try {
    const parts = Math.ceil(Number(job.bytes) / VIDEO_PART);
    for (let i = 0; i < parts; i += 3) {
      signal?.throwIfAborted();
      const batch = await Promise.all(
        Array.from({ length: Math.min(3, parts - i) }, (_, j) =>
          store.read(id, i + j),
        ),
      );
      for (const [j, bytes] of batch.entries()) {
        if (digest(bytes) !== job.parts[i + j])
          throw Error("Invalid video part");
        hash.update(bytes);
        await source.writeFile(bytes);
      }
    }
    if (
      (await source.stat()).size !== Number(job.bytes) ||
      hash.digest("hex") !== job.source_sha256
    )
      throw new Rejected(
        "Upload checksum mismatch. Discard and upload the original ZIP.",
      );
  } finally {
    await source.close();
  }
}

/** Render the immutable paid video snapshot from its currently published source. */
export async function renderPurchasedVideo(
  pool: Pool,
  store: TemplateStorage,
  publication: string,
  values: Record<string, string>,
  language: string,
  fontStyle: string,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  if (language !== "en" || fontStyle !== "template")
    throw new Rejected(
      "Final video delivery currently supports English with the template lettering.",
    );
  const job = (
    await pool.query(
      `SELECT d.*,p.id AS publication_id FROM admin_video_publications p
     JOIN admin_video_drafts d ON d.id=p.draft_id AND d.storage_scope=p.storage_scope
       AND d.template_key=p.template_key AND d.proof_id=p.proof_id
     WHERE p.id=$1 AND p.storage_scope=$2 AND p.published_at IS NOT NULL AND p.withdrawn_at IS NULL
       AND p.rights_confirmed AND d.state='ready'
       AND d.metadata->>'locale'='en-IN'`,
      [publication, store.scope],
    )
  ).rows[0];
  if (!job)
    throw new Rejected(
      "This video invitation is no longer available for delivery.",
    );
  const form = adminResponseSchemas.adminVideoDetail.parse(job.metadata.form);
  const input = videoOrderInput(form, values);
  const dir = await mkdtemp(join(tmpdir(), "vizha-video-order-"));
  try {
    await downloadSource(dir, store, job, signal);
    await writeFile(join(dir, "request.json"), JSON.stringify(input), {
      mode: 0o600,
    });
    const report = await runRenderer(dir, "order", signal);
    if (
      report.key !== job.template_key ||
      report.revision !== job.revision ||
      report.width !== 1080 ||
      report.height !== 1920
    )
      throw new Rejected(
        "The final video did not match the published 1080p template.",
      );
    const file = await open(join(dir, "final.mp4"), "r");
    try {
      const size = (await file.stat()).size;
      if (size < 30 || size > 13 * 1024 * 1024)
        throw new Rejected(
          "The final video exceeds the email attachment size limit.",
        );
      const bytes = await readFile(join(dir, "final.mp4"));
      return bytes;
    } finally {
      await file.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function saveLive(dir: string, store: TemplateStorage, id: string) {
  const bytes = await readFile(join(dir, "layout.json"));
  const layout = digest(bytes);
  await store.putDerived(id, layout, bytes);
  const film = await saveProof(join(dir, "live.mp4"), store, id);
  return { id, layout, ...film };
}

// Backfill one ready revision without changing any accepted edits or the proof.
// Compare the proof ID as well as the storage scope in case a render raced us.
export async function prepareLive(
  pool: Pool,
  store: TemplateStorage,
  id: string,
) {
  const job = (
    await pool.query(
      "SELECT * FROM admin_video_drafts WHERE storage_scope=$1 AND id=$2 AND state='ready'",
      [store.scope, id],
    )
  ).rows[0];
  if (!job) throw Error("Choose a ready draft in this environment.");
  if (job.metadata.live) return;
  const dir = await mkdtemp(join(tmpdir(), "vizha-live-"));
  const prefix = randomUUID();
  try {
    await downloadSource(dir, store, job);
    const report = await runRenderer(dir, "live");
    if (report.key !== job.template_key || report.revision !== job.revision)
      throw Error("Unexpected revision");
    const live = await saveLive(dir, store, prefix).catch(async (error) => {
      await store.remove(prefix);
      throw error;
    });
    const result = await pool.query(
      `UPDATE admin_video_drafts SET metadata=jsonb_set(metadata,'{live}',$4::jsonb)
       WHERE id=$1 AND storage_scope=$2 AND proof_id=$3 AND state='ready' AND NOT (metadata ? 'live')`,
      [id, store.scope, job.proof_id, live],
    );
    if (!result.rowCount) {
      await store.remove(prefix);
      throw Error("Draft changed. Retry after the current render.");
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Row locks last only for claiming and committing. A lost worker can never replace
// a newer proof because each attempt owns a different lease and object prefix.
export async function processVideo(pool: Pool, store: TemplateStorage) {
  const lease = randomUUID();
  const job = (
    await pool.query(
      `UPDATE admin_video_drafts SET state=CASE WHEN state='deleting' THEN state ELSE 'working' END,
 lease=CASE WHEN state='deleting' THEN NULL ELSE $2::uuid END,attempts=attempts+1,available_at=now()+interval '30 minutes',updated_at=now()
 WHERE id=(SELECT id FROM admin_video_drafts WHERE storage_scope=$1 AND state IN ('queued','working','deleting') AND available_at<=now()
 ORDER BY available_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`,
      [store.scope, lease],
    )
  ).rows[0];
  if (!job) return processClip(pool, store);
  const id = job.id;
  if (job.state === "deleting") {
    await store.remove(id);
    await pool.query(
      "DELETE FROM admin_video_drafts WHERE id=$1 AND state='deleting'",
      [id],
    );
    return true;
  }
  const liveId = randomUUID();
  let creatingLive = false;
  let dir: string | undefined,
    startedProof = false,
    committed = false;
  try {
    if (job.attempts > 3)
      throw new Rejected(
        "Processing stopped after three attempts. Check the worker and retry.",
      );
    dir = await mkdtemp(join(tmpdir(), "vizha-video-"));
    await downloadSource(dir, store, job);
    await writeFile(join(dir, "request.json"), JSON.stringify(job.requested), {
      mode: 0o600,
    });
    const report = await runRenderer(
      dir,
      job.metadata?.live ? "proof" : "both",
    );
    if (job.metadata?.live) report.live = job.metadata.live;
    else if (report.hasLayout) {
      creatingLive = true;
      report.live = await saveLive(dir, store, liveId);
    }
    delete report.hasLayout;
    if (report.selection) {
      startedProof = true;
      report.clip = await saveClip(dir, store, lease, report.selection);
    }
    delete report.selection;
    startedProof = true;
    const proof = await saveProof(join(dir, "proof.mp4"), store, lease);
    report.sample = await saveProof(
      join(dir, "sample.mp4"),
      store,
      lease,
      true,
    );
    await transaction(pool, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        "video-revision:" + store.scope + ":" + report.key,
      ]);
      if (!job.template_key) {
        const next = (
          await db.query(
            "SELECT coalesce(max(revision),0)+1 AS next FROM admin_video_drafts WHERE storage_scope=$1 AND template_key=$2",
            [store.scope, report.key],
          )
        ).rows[0].next;
        if (report.form.revision !== next)
          throw new Rejected(
            "Revision conflict. Export revision " +
              next +
              " for this template key.",
          );
      }
      const done = await db.query(
        `UPDATE admin_video_drafts SET state='ready',template_key=$3,revision=$4,metadata=$5,proof_id=$2,proof_bytes=$6,proof_sha256=$7,lease=NULL,requested=NULL,error=NULL,updated_at=now()
   WHERE id=$1 AND lease=$2`,
        [
          id,
          lease,
          report.key,
          report.form.revision,
          report,
          proof.size,
          JSON.stringify(proof.hashes),
        ],
      );
      if (!done.rowCount) throw Error("Video lease expired");
    });
    committed = true;
    if (job.proof_id)
      await store
        .remove(job.proof_id)
        .catch(() => console.warn("Old preview cleanup pending"));
  } catch (reason) {
    const retry = !(reason instanceof Rejected) && job.attempts < 3;
    const error =
      reason instanceof Rejected
        ? reason.message
        : "Video processing unavailable. Check the scanner and worker, then retry.";
    const saved = await pool.query(
      `UPDATE admin_video_drafts SET state=CASE WHEN $3 THEN 'queued' WHEN proof_id IS NULL THEN 'failed' ELSE 'ready' END,lease=NULL,
  requested=CASE WHEN $3 THEN requested ELSE NULL END,available_at=now()+interval '1 minute'*attempts,error=$4,updated_at=now() WHERE id=$1 AND lease=$2`,
      [id, lease, retry, retry ? null : error],
    );
    if (creatingLive && !committed && saved.rowCount)
      await store.remove(liveId);
    if (startedProof && !committed && saved.rowCount) await store.remove(lease);
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true });
  }
  return true;
}
