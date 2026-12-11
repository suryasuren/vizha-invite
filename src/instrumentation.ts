// Runs once when the Next.js server starts. Background jobs need the
// long-running Node.js server; they never start in the Edge runtime.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startScheduler } = await import("./server/jobs/scheduler");
  startScheduler();
}
