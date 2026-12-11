// Runs once when the Next.js server starts. Background jobs need a
// long-running Node.js server (Render); they never start in the Edge runtime
// or on Netlify, where scheduled functions run them instead.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startScheduler } = await import("./server/jobs/scheduler");
  startScheduler();
}
