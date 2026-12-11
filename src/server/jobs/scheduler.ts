// In-process scheduler for long-running Node hosts (Render). On Netlify the
// same jobs run as scheduled functions instead (netlify/functions/*), so this
// scheduler starts only when VIZHA_SCHEDULER=true is set explicitly.
//
// Each job keeps its Netlify cadence, never overlaps with itself, and logs a
// failure without crashing the web server. Jobs are idempotent and guarded by
// their own environment checks, so a missed tick (for example while a free
// staging instance sleeps) is caught up by the next one.

type Job = { name: string; everyMs: number; run: () => Promise<void> };

const jobs: Job[] = [
  {
    name: "payment.webhook.worker",
    everyMs: 60_000,
    run: async () => (await import("./payment-webhooks")).default(),
  },
  {
    name: "operations.monitor",
    everyMs: 5 * 60_000,
    run: async () => (await import("./operations-monitor")).default(),
  },
  {
    name: "photos.cleanup",
    everyMs: 15 * 60_000,
    run: async () => (await import("./photo-cleanup")).default(),
  },
];

const state = globalThis as typeof globalThis & {
  vizhaScheduler?: ReturnType<typeof setInterval>[];
};

export function startScheduler(env: NodeJS.ProcessEnv = process.env) {
  if (env.VIZHA_SCHEDULER !== "true" || env.NETLIFY === "true") return false;
  if (state.vizhaScheduler) return true;
  state.vizhaScheduler = jobs.map((job) => {
    let running = false;
    const tick = async () => {
      if (running) return;
      running = true;
      try {
        await job.run();
      } catch {
        // The job modules log their own structured failure events.
        console.error(
          JSON.stringify({
            event: "scheduler.job",
            job: job.name,
            failure: "FAILED",
          }),
        );
      } finally {
        running = false;
      }
    };
    const timer = setInterval(tick, job.everyMs);
    timer.unref();
    return timer;
  });
  console.log(
    JSON.stringify({
      event: "scheduler.started",
      jobs: jobs.map((job) => job.name),
    }),
  );
  return true;
}
