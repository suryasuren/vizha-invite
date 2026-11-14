import { backendConfig } from "./environment";
import { createPool, assertDatabaseIdentity } from "./database/pool";
import { createAuthentication } from "./auth/factory";
function createRuntime() {
  const config = backendConfig();
  const pool = createPool(config);
  return { config, pool, auth: createAuthentication(config, pool) };
}
type Runtime = ReturnType<typeof createRuntime>;
const globalRuntime = globalThis as typeof globalThis & {
  vizhaBackend?: Runtime;
  vizhaAuthFactory?: typeof createAuthentication;
};
export function backend() {
  // One bounded pool per process, including development hot reloads.
  const existing = globalRuntime.vizhaBackend;
  const config = backendConfig();
  if (
    existing &&
    (existing.config.databaseURL !== config.databaseURL ||
      existing.config.databaseCA !== config.databaseCA ||
      existing.config.origin !== config.origin ||
      existing.config.databaseId !== config.databaseId ||
      existing.config.environment !== config.environment ||
      existing.config.secret !== config.secret)
  )
    throw new Error("Backend configuration changed; restart the server.");
  // Next reloads environment settings during development, but this shared
  // runtime survives module reloads. Refresh mail settings without creating
  // another connection pool or retaining an obsolete recipient allowlist.
  if (
    existing &&
    (globalRuntime.vizhaAuthFactory !== createAuthentication ||
      existing.config.emailKey !== config.emailKey ||
      existing.config.emailFrom !== config.emailFrom ||
      existing.config.emailAllowlist.join(",") !==
        config.emailAllowlist.join(","))
  ) {
    globalRuntime.vizhaBackend = {
      config,
      pool: existing.pool,
      auth: createAuthentication(config, existing.pool),
    };
  }
  globalRuntime.vizhaAuthFactory = createAuthentication;
  return (globalRuntime.vizhaBackend ||= createRuntime());
}
export async function readyBackend() {
  const runtime = backend();
  await assertDatabaseIdentity(runtime.pool, backendConfig());
  return runtime;
}
