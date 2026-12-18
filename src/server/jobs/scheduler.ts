type Job = { name: string; everyMs: number; run: () => Promise<void> };

const jobs: Job[] = [
  {
    name: "payment.webhook.worker",
    everyMs: 60_000,
    run: async () => (await import("./payment-webhooks")).default(),
  },
  {
    name: "payment.notices",
    everyMs: 60000,
    run: async () => (await import("./payment-notices")).default(),
  },
  {
    name: "operations.monitor",
    everyMs: 5 * 60_000,
    run: async () => (await import("./operations-monitor")).default(),
  },
  {
    name: "admin.translations",
    everyMs: 60_000,
    run: async () => (await import("./translations")).default(),
  },
  {
    name: "admin.templates.cleanup",
    everyMs: 15 * 60_000,
    run: async () => (await import("./template-cleanup")).default(),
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
  if (env.VIZHA_SCHEDULER !== "true") return false;
  if (state.vizhaScheduler) return true;
  state.vizhaScheduler = jobs.map((job) => {
    let running = false;
    const tick = async () => {
      if (running) return;
      running = true;
      try {
        await job.run();
      } catch {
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
