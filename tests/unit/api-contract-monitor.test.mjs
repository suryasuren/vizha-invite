import assert from "node:assert/strict";
import test from "node:test";
import { inspectContractLogs } from "../../scripts/backend/api-contract-status.mjs";

const since = "2026-11-19T00:00:00Z";
const until = "2026-11-19T00:05:00Z";
const event = {
  event: "request.completed",
  timestamp: "2026-11-19T00:01:00Z",
  requestId: "a1111111-1111-4111-8111-111111111111",
  status: 200,
};
const inspect = (...rows) =>
  inspectContractLogs(rows.map(JSON.stringify).join("\n"), since, until);

test("known probe references detect incomplete exports even when observed events are healthy", () => {
  const missing = "b1111111-1111-4111-8111-111111111111";
  const source = JSON.stringify(event);
  const incomplete = inspectContractLogs(source, since, until, [
    event.requestId,
    missing,
  ]);
  assert.equal(incomplete.status, "INCOMPLETE");
  assert.equal(incomplete.expectedRequests, 2);
  assert.equal(incomplete.matchedRequests, 1);
  const complete = inspectContractLogs(source, since, until, [
    event.requestId,
    event.requestId,
  ]);
  assert.equal(complete.status, "PASS");
  assert.equal(complete.expectedRequests, 1);
  assert.doesNotMatch(JSON.stringify(incomplete), /b1111111/);
  assert.throws(() =>
    inspectContractLogs(source, since, until, ["private-cookie"]),
  );
});

test("contract monitoring detects failure, deduplicates transport replay and redacts log data", () => {
  const failure = {
    ...event,
    failure: "response_contract_invalid",
    status: 503,
    private: "private-session-token",
  };
  const result = inspect(
    event,
    { message: `platform-prefix\t${JSON.stringify(failure)}\n` },
    failure,
  );
  assert.equal(result.status, "FAIL");
  assert.equal(result.observedRequests, 1);
  assert.equal(result.responseContractFailures, 1);
  assert.doesNotMatch(JSON.stringify(result), /private-session-token|a1111111/);
  assert.equal(inspect(event).status, "PASS");
});

test("missing, stale and malformed monitoring evidence never passes", () => {
  for (const rows of [
    [],
    [{ message: "platform startup" }],
    [{ ...event, timestamp: "2026-11-18T00:01:00Z" }],
    [{ ...event, timestamp: "invalid" }],
    [{ ...event, requestId: "not-a-reference" }],
  ])
    assert.equal(inspect(...rows).status, "INCOMPLETE");
  assert.equal(
    inspectContractLogs("not-json", since, until).status,
    "INCOMPLETE",
  );
  assert.equal(
    inspectContractLogs(JSON.stringify(event) + "\nnot-json", since, until)
      .status,
    "INCOMPLETE",
  );
  assert.throws(() => inspectContractLogs("", until, since));
  assert.throws(() => inspectContractLogs("", "invalid", until));
  assert.throws(() => inspectContractLogs("", "2026-11-17T00:00:00Z", until));
});
