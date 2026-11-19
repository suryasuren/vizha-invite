import { backendConfig } from "../../src/server/environment";
import {
  assertDatabaseIdentity,
  createPool,
} from "../../src/server/database/pool";
import { assertDatabaseSchema } from "../../src/server/database/schema";
import { operationsStore } from "../../src/server/operations/store.js";
import { inspectOperations } from "../../src/server/operations/monitor";
import { inspectCertificates } from "../../src/server/operations/certificates.js";
import { websiteAssetOrigin } from "../../src/server/website-assets.js";
import {
  notifyObservation,
  operationalAlertSender,
} from "../../src/server/operations/alerts.js";

export default async function operationsMonitor() {
  if (process.env.VIZHA_OPERATIONS_ENABLED !== "true") return;
  const environment = backendConfig();
  if (environment.environment !== "staging" || environment.local)
    throw Error("Isolated hosted staging monitoring required.");
  const signal = AbortSignal.timeout(24000);
  const store = operationsStore({ signal });
  const pool = createPool(environment, false, 1);
  try {
    let result;
    try {
      await assertDatabaseIdentity(pool, environment);
      await assertDatabaseSchema(pool);
      result = await inspectOperations(pool, store);
      const certificates = await inspectCertificates(
        [environment.origin, websiteAssetOrigin],
        { signal },
      );
      result = { ...result, certificates };
      if (certificates.status !== "PASS") {
        result.observation.failedChecks.push("certificate_lifetimes");
        result.observation.status = "FAIL";
      }
    } catch {
      result = {
        observation: {
          observedAt: new Date().toISOString(),
          status: "FAIL",
          failedChecks: ["inspection_available"],
        },
      };
    }
    await store.setJSON("monitor/latest", result);
    let notification = { status: "DISABLED" };
    if (process.env.VIZHA_OPERATIONS_ALERTS_ENABLED === "true") {
      const recipient = process.env.VIZHA_OPERATIONS_ALERT_EMAIL || "";
      if (!environment.emailAllowlist.includes(recipient))
        throw Error("Alert recipient must be explicitly allowlisted.");
      const send = operationalAlertSender(
        { key: environment.emailKey, from: environment.emailFrom, recipient },
        fetch,
        signal,
      );
      notification = await notifyObservation(store, send, result.observation);
    }
    console.log(
      JSON.stringify({
        event: "operations.monitor",
        ...result.observation,
        notification,
      }),
    );
  } catch {
    console.error(
      JSON.stringify({ event: "operations.monitor", failure: "UNAVAILABLE" }),
    );
    throw Error("Operational monitoring unavailable.");
  } finally {
    await pool.end();
  }
}

export const config = { schedule: "*/5 * * * *" };
