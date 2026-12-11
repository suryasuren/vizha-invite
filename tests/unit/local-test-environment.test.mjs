import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";

const source = await readFile(
  new URL("../../scripts/testing/local-test-environment.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { useLocalStagingForTests: configureLocalTestEnvironment } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);
const local = {
  STAGING_DATABASE_URL:
    "postgresql://vizha_staging_app:synthetic@127.0.0.1:55432/vizha_staging",
  STAGING_DATABASE_DIRECT_URL:
    "postgresql://vizha_staging_migrations:synthetic@127.0.0.1:55432/vizha_staging",
  STAGING_DATABASE_ID: "00000000-0000-4000-8000-000000000001",
  STAGING_AUTH_SECRET: "synthetic-test-only",
};
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "vizha-test-environment-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return join(dir, "config.json");
}

test("complete local credentials normalize role/TLS without reading a saved file", async (t) => {
  const env = {
    ...local,
    STAGING_DATABASE_ROLE: "stale_hosted_role",
    STAGING_DATABASE_CA: "stale-hosted-ca",
  };
  await configureLocalTestEnvironment(env, await fixture(t));
  assert.deepEqual(env, {
    ...local,
    STAGING_DATABASE_ROLE: "vizha_staging_app",
    STAGING_DATABASE_CA: "",
  });
});

test("mixed local/hosted credentials require the complete private local configuration", async (t) => {
  const file = await fixture(t);
  const env = {
    ...local,
    STAGING_DATABASE_DIRECT_URL:
      "postgresql://migration:synthetic@database.invalid:5432/postgres",
  };
  const before = { ...env };
  await assert.rejects(configureLocalTestEnvironment(env, file), /unavailable/);
  assert.deepEqual(env, before, "Reject before changing any environment field");
  await writeFile(file, JSON.stringify(local), { mode: 0o600 });
  await configureLocalTestEnvironment(env, file);
  assert.equal(
    env.STAGING_DATABASE_DIRECT_URL,
    local.STAGING_DATABASE_DIRECT_URL,
  );
  assert.equal(env.STAGING_DATABASE_URL, local.STAGING_DATABASE_URL);
});

test("both configured and saved URLs reject alternate hosts, query overrides and wrong identities", async (t) => {
  const file = await fixture(t);
  for (const key of ["STAGING_DATABASE_URL", "STAGING_DATABASE_DIRECT_URL"]) {
    const url = local[key];
    for (const value of [
      url.replace("127.0.0.1", "database.invalid"),
      url.replace("55432", "5432"),
      url.replace("/vizha_staging", "/postgres"),
      url.replace("postgresql:", "https:"),
      url.replace(/vizha_staging_(app|migrations):/, "other_role:"),
      url.replace(":synthetic@", "@"),
      `${url}?host=database.invalid`,
      `${url}?port=5432`,
      `${url}#ignored`,
      "",
    ]) {
      const env = { ...local, [key]: value };
      const before = { ...env };
      await rm(file, { force: true });
      await assert.rejects(
        configureLocalTestEnvironment(env, file),
        /unavailable/,
      );
      await writeFile(file, JSON.stringify(env), { mode: 0o600 });
      await assert.rejects(
        configureLocalTestEnvironment(env, file),
        /Invalid local/,
      );
      assert.deepEqual(env, before);
    }
  }
});

test("malformed saved configuration and missing identity or secret fail without partial updates", async (t) => {
  const file = await fixture(t);
  for (const saved of [
    null,
    [],
    "private-details",
    { ...local, STAGING_DATABASE_ID: "" },
    { ...local, STAGING_AUTH_SECRET: " " },
  ]) {
    await writeFile(file, JSON.stringify(saved), { mode: 0o600 });
    const env = {};
    await assert.rejects(configureLocalTestEnvironment(env, file), {
      message: "Invalid local test database configuration.",
    });
    assert.deepEqual(env, {});
  }
  await writeFile(file, "{private-invalid-json", { mode: 0o600 });
  await assert.rejects(configureLocalTestEnvironment({}, file), {
    message:
      "Local test credentials are unavailable. Tests cannot run against a hosted database.",
  });
});
