import { readFile } from "node:fs/promises";

/** Destructive fixtures always target the isolated local test cluster. */
export async function useLocalStagingForTests() {
  const keys = [
    "STAGING_DATABASE_URL",
    "STAGING_DATABASE_DIRECT_URL",
    "STAGING_DATABASE_ID",
    "STAGING_AUTH_SECRET",
  ] as const;
  function isLocal(value: string | undefined) {
    try {
      const url = new URL(value || "");
      return (
        url.hostname === "127.0.0.1" &&
        url.port === "55432" &&
        url.pathname === "/vizha_staging"
      );
    } catch {
      return false;
    }
  }
  if (isLocal(process.env.STAGING_DATABASE_URL)) return;
  let saved: Record<string, string>;
  try {
    saved = JSON.parse(
      await readFile(".local/staging/local-test-environment.json", "utf8"),
    );
  } catch {
    throw Error(
      "Local test credentials are unavailable. Tests cannot run against a hosted database.",
    );
  }
  if (
    !isLocal(saved.STAGING_DATABASE_URL) ||
    !isLocal(saved.STAGING_DATABASE_DIRECT_URL) ||
    keys.some((k) => !saved[k])
  )
    throw Error("Invalid local test database configuration.");
  for (const key of keys) process.env[key] = saved[key];
  process.env.STAGING_DATABASE_ROLE = "vizha_staging_app";
  process.env.STAGING_DATABASE_CA = "";
}
