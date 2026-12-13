// TEMPORARY (R6): measures the Render (Singapore) to Supabase (Mumbai) round
// trip so query-count work or a region move is decided from evidence.
// Staging-only, opt-in, at most once a minute; logs timings only. Remove
// after the measurement.
import type { Pool } from "pg";

const intervalMs = 60 * 1000;
const samples = 5;
let lastRun = 0;

const elapsed = (start: number) =>
  Math.round((performance.now() - start) * 10) / 10;

export async function measureDatabaseLatency(pool: Pool) {
  let started = performance.now();
  const client = await pool.connect();
  const connectMs = elapsed(started);
  const queryMs: number[] = [];
  try {
    for (let i = 0; i < samples; i++) {
      started = performance.now();
      await client.query("SELECT 1");
      queryMs.push(elapsed(started));
    }
  } finally {
    client.release();
  }
  const sorted = [...queryMs].sort((a, b) => a - b);
  return {
    connectMs,
    queryMs,
    minMs: sorted[0],
    medianMs: sorted[Math.floor(sorted.length / 2)],
  };
}

export function logDatabaseLatency(pool: Pool, now = Date.now()) {
  if (
    process.env.APP_ENV !== "staging" ||
    process.env.VIZHA_DB_LATENCY_PROBE !== "true" ||
    now - lastRun < intervalMs
  )
    return;
  lastRun = now;
  void measureDatabaseLatency(pool).then(
    (result) => {
      try {
        console.log(
          JSON.stringify({
            event: "db_latency.probe",
            timestamp: new Date().toISOString(),
            ...result,
          }),
        );
      } catch {}
    },
    () => {
      try {
        console.log(
          JSON.stringify({
            event: "db_latency.probe",
            timestamp: new Date().toISOString(),
            failed: true,
          }),
        );
      } catch {}
    },
  );
}
