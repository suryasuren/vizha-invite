import { lstatSync, mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

/**
 * Directory of the local test PostgreSQL's Unix socket: .local/staging, or
 * a private folder under /tmp when the project path is too long for a
 * socket (macOS allows 103 bytes).
 */
export function localPostgresHost(root = resolve(".local/staging")) {
  if (Buffer.byteLength(`${root}/.s.PGSQL.55432`) <= 103) return root;
  const uid = process.getuid?.();
  const short = `/tmp/vizha-pg-${uid}`;
  mkdirSync(short, { recursive: true, mode: 0o700 });
  const info = lstatSync(short);
  if (
    !info.isDirectory() ||
    info.isSymbolicLink() ||
    info.uid !== uid ||
    info.mode & 0o077
  )
    throw Error(`${short} must be a private directory owned by this user.`);
  return short;
}

export async function useLocalStagingForTests(
  env: NodeJS.ProcessEnv = process.env,
  configPath = ".local/staging/local-test-environment.json",
) {
  const keys = [
    "STAGING_DATABASE_URL",
    "STAGING_DATABASE_DIRECT_URL",
    "STAGING_DATABASE_ID",
    "STAGING_AUTH_SECRET",
  ] as const;
  function isLocal(value: unknown, role: string) {
    try {
      if (typeof value !== "string") return false;
      const url = new URL(value);
      return (
        ["postgres:", "postgresql:"].includes(url.protocol) &&
        url.hostname === "127.0.0.1" &&
        url.port === "55432" &&
        url.pathname === "/vizha_staging" &&
        url.username === role &&
        Boolean(url.password) &&
        !url.search &&
        !url.hash
      );
    } catch {
      return false;
    }
  }
  function valid(
    value: unknown,
  ): value is Record<(typeof keys)[number], string> {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return false;
    const candidate = value as Record<string, unknown>;
    return (
      isLocal(candidate.STAGING_DATABASE_URL, "vizha_staging_app") &&
      isLocal(
        candidate.STAGING_DATABASE_DIRECT_URL,
        "vizha_staging_migrations",
      ) &&
      keys.every(
        (key) => typeof candidate[key] === "string" && candidate[key].trim(),
      )
    );
  }
  let saved: unknown = env;
  if (!valid(saved)) {
    try {
      saved = JSON.parse(await readFile(configPath, "utf8"));
    } catch {
      throw Error(
        "Local test credentials are unavailable. Tests cannot run against a hosted database.",
      );
    }
  }
  if (!valid(saved)) throw Error("Invalid local test database configuration.");
  for (const key of keys) env[key] = saved[key];
  env.STAGING_DATABASE_ROLE = "vizha_staging_app";
  env.STAGING_DATABASE_CA = "";
}
