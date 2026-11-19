import assert from "node:assert/strict";
import { generatedTestDatabase } from "./isolated-test-database";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { BackendConfig } from "../../src/server/environment";
import {
  assertDatabaseIdentity,
  transaction,
} from "../../src/server/database/pool";
import { rateKey } from "../../src/server/auth/rate-limit";

function prefix(runId: string) {
  assert.match(
    runId,
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
  );
  return `quality-${runId}-`;
}

export function qualityFixtureEmail(runId: string) {
  return `${prefix(runId)}${randomUUID()}@example.invalid`;
}

export async function cleanupQualityFixtures(
  pool: Pool,
  config: BackendConfig,
  runId: string,
) {
  const match = prefix(runId);
  const url = new URL(config.databaseURL);
  assert.equal(config.environment, "staging");
  assert.equal(config.local, true);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.port, "55432");
  assert(generatedTestDatabase(config.databaseURL, config.databaseId));
  await assertDatabaseIdentity(pool, config);
  return transaction(pool, async (client) => {
    const { rows } = await client.query(
      "SELECT id,email FROM users WHERE starts_with(email,$1) AND right(email,16)='@example.invalid' FOR UPDATE",
      [match],
    );
    const ids = rows.map((row) => row.id);
    // A paid-order fixture requires its dedicated reconciliation/cleanup owner.
    assert.equal(
      (
        await client.query(
          "SELECT count(*)::int AS n FROM orders WHERE user_id=ANY($1::text[])",
          [ids],
        )
      ).rows[0].n,
      0,
    );
    await client.query(
      "DELETE FROM account_audit_events WHERE user_id=ANY($1::text[])",
      [ids],
    );
    await client.query("DELETE FROM users WHERE id=ANY($1::text[])", [ids]);
    for (const kind of [
      "sign-in-otp-",
      "email-verification-otp-",
      "forget-password-otp-",
    ])
      await client.query(
        "DELETE FROM auth_verifications WHERE starts_with(identifier,$1) AND right(identifier,16)='@example.invalid'",
        [kind + match],
      );
    const keys = rows.flatMap(({ id, email }) => [
      ...["cooldown", "hour", "attempt"].map((label) =>
        rateKey(config.secret, `${label}:${email}`),
      ),
      ...["cart:read", "cart:write", "profile:write", "orders:read"].map(
        (operation) => rateKey(config.secret, `staging:${operation}:${id}`),
      ),
    ]);
    await client.query("DELETE FROM request_limits WHERE key=ANY($1::text[])", [
      keys,
    ]);
    assert.equal(
      (
        await client.query(
          "SELECT count(*)::int AS n FROM users WHERE starts_with(email,$1) AND right(email,16)='@example.invalid'",
          [match],
        )
      ).rows[0].n,
      0,
    );
    return {
      status: "PASS",
      removedUsers: rows.length,
      scope:
        "Exact generated quality-run accounts, cascaded records, OTP identifiers and owned rate keys in the isolated local test database.",
    };
  });
}
