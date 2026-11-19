import { z } from "zod";
import { operationsStore } from "./store.js";

export const operationEventSchema = z
  .strictObject({
    event: z.literal("request.completed"),
    requestId: z.uuid(),
    timestamp: z.iso.datetime(),
    operation: z.string().regex(/^[a-z][a-z0-9_.]{0,63}$/),
    status: z.number().int().min(100).max(599),
    durationMs: z.number().int().nonnegative().max(86400000),
    outcome: z.enum(["success", "rejected", "error"]),
    failure: z
      .enum([
        "dependency_unavailable",
        "dependency_timeout",
        "database_conflict",
        "unexpected",
        "response_contract_invalid",
      ])
      .optional(),
  })
  .refine(
    (event) =>
      event.outcome ===
      (event.status >= 500
        ? "error"
        : event.status >= 400
          ? "rejected"
          : "success"),
  );

export function eventMinute(timestamp) {
  return new Date(timestamp)
    .toISOString()
    .slice(0, 16)
    .replace("T", "/")
    .replace(":", "/");
}

export async function recordOperation(value, store = operationsStore()) {
  const event = operationEventSchema.parse(value);
  const suffix = `${eventMinute(event.timestamp)}/${event.requestId}`;
  const writes = [store.setJSON(`logs/${suffix}`, event, { onlyIfNew: true })];
  if (event.status >= 500)
    writes.push(
      store.setJSON(
        `faults/${suffix}`,
        { failure: event.failure || "http_error" },
        { onlyIfNew: true },
      ),
    );
  const outcomes = await Promise.allSettled(writes);
  if (outcomes.some((result) => result.status === "rejected"))
    throw Error("Operational event persistence is incomplete.");
}

export function scheduleOperation(event, schedule) {
  if (
    process.env.VIZHA_OPERATIONS_ENABLED !== "true" ||
    process.env.APP_ENV !== "staging"
  )
    return;
  try {
    schedule(async () => {
      try {
        await recordOperation(event);
      } catch {
        console.error(
          JSON.stringify({
            event: "operation.log.failed",
            failure: "UNAVAILABLE",
          }),
        );
      }
    });
  } catch {
    console.error(
      JSON.stringify({
        event: "operation.log.failed",
        failure: "SCHEDULER_UNAVAILABLE",
      }),
    );
  }
}

export async function recentOperationFaults(store, now = Date.now()) {
  let count = 0;
  for (let offset = 0; offset < 6; offset++) {
    const prefix = `faults/${eventMinute(now - offset * 60000)}/`;
    for await (const page of store.list({ prefix, paginate: true })) {
      count += page.blobs.length;
      if (count >= 1000) return { count, complete: false };
    }
  }
  return { count, complete: true };
}

export async function cleanupOperationLogs(
  store,
  now = Date.now(),
  limit = 1000,
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 5000)
    throw Error("Invalid log cleanup limit.");
  const cutoff = new Date(now - 7 * 86400000).toISOString().slice(0, 10);
  let removed = 0;
  for (const root of ["logs/", "faults/"]) {
    for await (const page of store.list({
      prefix: root,
      directories: true,
      paginate: true,
    })) {
      for (const directory of page.directories) {
        const match = /^(logs|faults)\/(\d{4}-\d{2}-\d{2})\/$/.exec(directory);
        if (!match || match[2] >= cutoff) continue;
        for await (const entries of store.list({
          prefix: directory,
          paginate: true,
        })) {
          for (const entry of entries.blobs) {
            if (!entry.key.startsWith(directory))
              throw Error("Log cleanup scope mismatch.");
            if (removed >= limit) return { removed, complete: false };
            await store.delete(entry.key);
            removed++;
          }
        }
      }
    }
  }
  return { removed, complete: true };
}
