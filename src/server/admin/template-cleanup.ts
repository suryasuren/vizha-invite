import type { Pool } from "pg";
import type { TemplateStorage } from "./storage";

// Claimed with a timeout. Keys are never reused, so a retry after a crash is safe.
export async function cleanTemplateFiles(
  pool: Pool,
  storage: TemplateStorage,
  id?: string,
) {
  const { rows } = await pool.query(
    `UPDATE admin_template_cleanup SET attempts=attempts+1,
    retry_at=now()+interval '5 minutes'*least(288,power(2,least(attempts,9)))
    WHERE id=(SELECT id FROM admin_template_cleanup WHERE storage_scope=$1 AND cleaned_at IS NULL
    AND retry_at<=now() AND ($2::uuid IS NULL OR id=$2) ORDER BY retry_at LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING id,attempts`,
    [storage.scope, id ?? null],
  );
  const job = rows[0];
  if (!job) return false;
  try {
    await storage.remove(job.id);
    await pool.query(
      "UPDATE admin_template_cleanup SET cleaned_at=now() WHERE id=$1",
      [job.id],
    );
  } catch {
    console.error(
      JSON.stringify({
        event: "admin.template.cleanup_failed",
        id: job.id,
        attempt: job.attempts,
      }),
    );
  }
  return true;
}

export async function cleanupTemplates(pool: Pool, storage: TemplateStorage) {
  const expired = await pool.query(
    `DELETE FROM admin_template_uploads WHERE id IN (
    SELECT id FROM admin_template_uploads WHERE storage_scope=$1 AND state<>'complete'
    AND (state='deleting' OR last_activity<now()-interval '7 days')
    ORDER BY last_activity LIMIT 10 FOR UPDATE SKIP LOCKED)`,
    [storage.scope],
  );
  const until = Date.now() + 60000;
  for (let i = 0; i < 10 && Date.now() < until; i++)
    if (!(await cleanTemplateFiles(pool, storage))) break;
  return expired.rowCount;
}
