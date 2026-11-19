import { testDatabaseName } from "../../scripts/backend/isolated-test-database";
import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { backendConfig } from "../../src/server/environment";
import { createPool } from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import manifest from "../../src/server/database/schema-manifest.json";
import { GET } from "../../src/app/api/health/route";
import { backend } from "../../src/server/runtime";

function requireIsolatedDatabase() {
  const url = new URL(backendConfig().directURL);
  if (
    process.env.VIZHA_BACKEND_TEST !== "true" ||
    url.hostname !== "127.0.0.1" ||
    url.port !== "55432" ||
    url.pathname !== "/" + testDatabaseName()
  )
    throw Error("Isolated local test database required.");
}

test("release schema manifest covers every immutable migration exactly", async () => {
  const directory = new URL(
    "../../src/server/database/migrations/",
    import.meta.url,
  );
  const names = (await readdir(directory))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  assert.deepEqual(Object.keys(manifest), names);
  for (const name of names) {
    assert.equal(
      manifest[name as keyof typeof manifest],
      createHash("sha256")
        .update(await readFile(new URL(name, directory)))
        .digest("hex"),
      name,
    );
  }
});

test("schema readiness rejects missing or changed migrations and permits forward additions", async () => {
  const config = backendConfig();
  requireIsolatedDatabase();
  const app = createPool(config),
    editor = createPool(config, true);
  const client = await editor.connect();
  try {
    await assertDatabaseSchema(app);
    await assert.rejects(app.query("SELECT * FROM schema_migrations"), {
      code: "42501",
    });
    await assert.rejects(
      app.query("UPDATE release_schema SET checksum=checksum WHERE false"),
      { code: "42501" },
    );
    await client.query("BEGIN");
    const [name, checksum] = Object.entries(manifest).at(-1)!;
    await client.query("DELETE FROM schema_migrations WHERE name=$1", [name]);
    await assert.rejects(assertDatabaseSchema(client), {
      code: "SCHEMA_MISMATCH",
      status: 503,
    });
    await client.query(
      "INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)",
      [name, "0".repeat(64)],
    );
    await assert.rejects(assertDatabaseSchema(client), {
      code: "SCHEMA_MISMATCH",
    });
    await client.query(
      "UPDATE schema_migrations SET checksum=$2 WHERE name=$1",
      [name, checksum],
    );
    await client.query(
      "INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)",
      ["999_forward_test.sql", "a".repeat(64)],
    );
    await assertDatabaseSchema(client);
  } finally {
    await client.query("ROLLBACK");
    client.release();
    await app.end();
    await editor.end();
  }
});

test("health verifies the release schema and hides database failure details", async () => {
  requireIsolatedDatabase();
  const runtime = backend();
  try {
    const response = await GET();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "ready" });
    assert.match(response.headers.get("cache-control")!, /no-store/);
  } finally {
    await runtime.pool.end();
  }
  const response = await GET();
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: "unavailable" });
  assert.match(response.headers.get("cache-control")!, /no-store/);
  assert.match(response.headers.get("x-request-id")!, /^[0-9a-f-]{36}$/);
});
