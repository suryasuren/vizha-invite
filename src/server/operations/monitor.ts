import { issues } from "../payments/reviews";
import type { Pool } from "pg";
import { authenticationLifetimeStatus } from "../maintenance/authentication";
import { webhookInboxStatus } from "../payments/inbox";
import { transaction } from "../database/pool";
import { cleanupOperationLogs, recentOperationFaults } from "./logs.js";
import type { operationsStore } from "./store.js";

type Store = ReturnType<typeof operationsStore>;
import { photoCredentialStatus } from "../uploads/credentials.js";
import { deliveryArchiveCredentialStatus } from "../delivery/archive-config.js";

export async function inspectOperations(pool: Pool, store: Store) {
  const failedChecks: string[] = [];
  let authentication:
    Awaited<ReturnType<typeof authenticationLifetimeStatus>> | undefined;
  let queue: Awaited<ReturnType<typeof webhookInboxStatus>> | undefined;
  let faults;
  let retention;
  const photoStorage = photoCredentialStatus();
  const deliveryStorage = deliveryArchiveCredentialStatus(
    process.env.APP_ENV || "staging",
  );
  try {
    await transaction(pool, async (client) => {
      await client.query("SET LOCAL statement_timeout='2000ms'");
      authentication = await authenticationLifetimeStatus(client);
      queue = await webhookInboxStatus(client);
      if ((await issues(client)).length) failedChecks.push("payment_review");
    });
    if (
      authentication!.status !== "PASS" ||
      photoStorage.rotationDue ||
      deliveryStorage.rotationDue
    )
      failedChecks.push("credential_lifetimes");
    if (
      queue!.some(
        (row) =>
          row.state === "dead" ||
          (row.state !== "processed" && row.oldest_seconds > 120),
      )
    )
      failedChecks.push("webhook_backlog");
    faults = await recentOperationFaults(store);
    if (faults.count || !faults.complete) failedChecks.push("api_failures");
    retention = await cleanupOperationLogs(store);
    if (!retention.complete) failedChecks.push("log_retention");
  } catch {
    failedChecks.push("inspection_available");
  }
  return {
    observation: {
      observedAt: new Date().toISOString(),
      status: failedChecks.length ? "FAIL" : "PASS",
      failedChecks,
    },
    authentication,
    queue,
    faults,
    retention,
    photoStorage,
    deliveryStorage,
  };
}
