import { randomUUID } from "node:crypto";
import { z } from "zod";
import { decodeJSONBody, readRequestBody } from "../request-body.js";

const checkName = z.enum([
  "credential_lifetimes",
  "webhook_backlog",
  "api_failures",
  "log_retention",
  "inspection_available",
  "certificate_lifetimes",
]);
export const observationSchema = z
  .strictObject({
    observedAt: z.iso.datetime(),
    status: z.enum(["PASS", "FAIL"]),
    failedChecks: z.array(checkName).max(6),
  })
  .refine(
    (value) => (value.status === "PASS") === (value.failedChecks.length === 0),
  );
const notificationSchema = observationSchema.safeExtend({ id: z.uuid() });
const stateSchema = z.strictObject({
  version: z.literal(1),
  lastStatus: z.enum(["PASS", "FAIL"]),
  pending: notificationSchema.nullable(),
  lease: z
    .strictObject({ token: z.uuid(), until: z.number().int().positive() })
    .nullable(),
});

/** Persist the notification identity before delivery; a lost acknowledgement reuses it. */
export async function notifyObservation(
  store,
  send,
  value,
  { now = Date.now(), id = randomUUID } = {},
) {
  const observation = observationSchema.parse(value);
  const previous = await store.getWithMetadata("monitor/state", {
    type: "json",
  });
  const state = previous
    ? stateSchema.parse(previous.data)
    : { version: 1, lastStatus: "PASS", pending: null, lease: null };
  if (state.lease && state.lease.until > now) return { status: "BUSY" };
  if (!state.pending && observation.status === state.lastStatus)
    return { status: "UNCHANGED" };
  const pending = state.pending || { ...observation, id: id() };
  if (now - Date.parse(pending.observedAt) >= 23 * 3600000)
    return { status: "ATTENTION", reason: "NOTIFICATION_TOO_OLD" };
  if (previous && !previous.etag)
    throw Error("Missing conditional-write identity.");
  const token = id();
  const leased = await store.setJSON(
    "monitor/state",
    {
      ...state,
      pending,
      lease: { token, until: now + 60000 },
    },
    previous ? { onlyIfMatch: previous.etag } : { onlyIfNew: true },
  );
  if (!leased.modified) return { status: "BUSY" };
  if (!leased.etag) throw Error("Missing conditional-write identity.");
  await send(pending);
  const finished = await store.setJSON(
    "monitor/state",
    {
      version: 1,
      lastStatus: pending.status,
      pending: null,
      lease: null,
    },
    { onlyIfMatch: leased.etag },
  );
  return {
    status: finished.modified ? "SENT" : "RETRY",
    transition: pending.status,
  };
}

export function operationalAlertSender(
  { key, from, recipient },
  request = fetch,
  signal,
) {
  if (
    !key ||
    typeof from !== "string" ||
    /[\r\n]/.test(from) ||
    !z.email().safeParse(recipient).success
  )
    throw Error("Operational alert delivery is not configured.");
  return async (value) => {
    const notice = notificationSchema.parse(value);
    const deadline = AbortSignal.timeout(5000);
    const cancellation = signal
      ? AbortSignal.any([signal, deadline])
      : deadline;
    const response = await request("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `operations-staging-${notice.id}`,
      },
      body: JSON.stringify({
        from,
        to: [recipient],
        subject: `Vizha staging operations: ${notice.status === "PASS" ? "recovered" : "attention required"}`,
        text: `Environment: isolated staging\nObserved: ${notice.observedAt}\nStatus: ${notice.status}\nChecks: ${notice.failedChecks.join(", ") || "all healthy"}\nInspect private operational logs using the documented runbook. This message contains no customer or credential data.`,
      }),
      signal: cancellation,
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw Error("Operational notification was not acknowledged.");
    }
    let reply;
    try {
      reply = decodeJSONBody(
        await readRequestBody(
          {
            headers: response.headers,
            body: response.body,
            signal: cancellation,
          },
          65536,
        ),
      );
    } catch {
      throw Error("Operational notification acknowledgement is invalid.");
    }
    if (
      typeof reply?.id !== "string" ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(reply.id)
    )
      throw Error("Operational notification acknowledgement is invalid.");
  };
}
