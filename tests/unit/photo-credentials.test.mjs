import assert from "node:assert/strict";
import test from "node:test";
import { photoCredentialStatus } from "../../src/server/uploads/credentials.js";

test("private photo credentials have bounded expiry and a seven-day rotation warning without disclosing values", () => {
  const now = Date.parse("2026-11-19T00:00:00Z");
  const env = {
    PHOTO_R2_ACCESS_KEY_ID: "a".repeat(32),
    PHOTO_R2_SECRET_ACCESS_KEY: "b".repeat(64),
    PHOTO_R2_KEY_EXPIRES_AT: "2026-12-18T00:00:00Z",
  };
  const healthy = photoCredentialStatus(env, now);
  assert(
    healthy.enabled &&
      healthy.valid &&
      !healthy.expired &&
      !healthy.rotationDue,
  );
  assert.doesNotMatch(JSON.stringify(healthy), /aaaa|bbbb/);
  assert(
    photoCredentialStatus(env, Date.parse("2026-12-11T00:00:00Z")).rotationDue,
  );
  assert(
    photoCredentialStatus(env, Date.parse(env.PHOTO_R2_KEY_EXPIRES_AT)).expired,
  );
  assert(
    photoCredentialStatus({ ...env, PHOTO_R2_KEY_EXPIRES_AT: "invalid" }, now)
      .rotationDue,
  );
  assert(
    photoCredentialStatus(
      { PHOTO_R2_ACCESS_KEY_ID: env.PHOTO_R2_ACCESS_KEY_ID },
      now,
    ).rotationDue,
  );
  assert.equal(photoCredentialStatus({}, now).enabled, false);
});
