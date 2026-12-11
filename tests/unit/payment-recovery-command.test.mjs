import assert from "node:assert/strict";
import { test } from "node:test";
import { recoveryArguments } from "../../scripts/operations/recover-payment-args.mjs";

test("operator recovery accepts opaque auth IDs and rejects unsafe or ambiguous arguments", () => {
  const fingerprint = "a".repeat(64);
  for (const userId of [
    "aB0123456789cD0123456789eF0123456789",
    "9c9de133-06e5-4a3f-a765-94c07e533497",
  ])
    assert.deepEqual(recoveryArguments(["--reconcile", fingerprint, userId]), {
      fingerprint,
      userId,
    });
  for (const args of [
    [],
    ["--create", fingerprint, "account"],
    ["--reconcile", fingerprint.slice(1), "account"],
    ["--reconcile", fingerprint, ""],
    ["--reconcile", fingerprint, " account "],
    ["--reconcile", fingerprint, "account\n"],
    ["--reconcile", fingerprint, "a".repeat(129)],
    ["--reconcile", fingerprint, "account", "another-account"],
  ])
    assert.throws(() => recoveryArguments(args));
});
