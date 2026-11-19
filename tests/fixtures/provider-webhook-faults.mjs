import { createHash, randomUUID } from "node:crypto";

// Temporary isolated-staging transport faults; never part of the product deploy.
export function providerWebhookFaults({
  application,
  authenticate,
  readBody,
  store,
  now = Date.now,
}) {
  return async (request, context) => {
    if (request.method !== "POST") return application(request, context);
    const raw = await readBody(request.clone());
    let event;
    try {
      event = authenticate(raw, request.headers);
    } catch {
      return application(request, context);
    }
    const control = await store.get("control", { type: "json" });
    const time = now();
    if (
      !control ||
      !/^order_[A-Za-z0-9]+$/.test(control.orderId) ||
      event.orderId !== control.orderId ||
      !Number.isSafeInteger(control.expiresAt) ||
      control.expiresAt <= time ||
      control.expiresAt - time > 15 * 60_000
    )
      return application(request, context);

    const observation = {
      eventId: event.eventId,
      type: event.type,
      payloadSha256: createHash("sha256").update(raw).digest("hex"),
      receivedAt: new Date(time).toISOString(),
      action: "forward",
      applicationStatus: null,
      transportStatus: null,
    };
    let response;
    if (event.type === "payment.captured" && !control.releaseCaptured) {
      observation.action = "hold-captured";
      response = new Response(null, { status: 503 });
    } else {
      response = await application(request, context);
      observation.applicationStatus = response.status;
      if (
        response.ok &&
        ["order.paid", "refund.processed"].includes(event.type)
      ) {
        const claim = await store.setJSON(
          `ack-loss/${event.eventId}`,
          { payloadSha256: observation.payloadSha256 },
          { onlyIfNew: true },
        );
        if (claim.modified) {
          observation.action = "lose-acknowledgement";
          await response.body?.cancel();
          response = new Response(null, { status: 503 });
        }
      }
    }
    observation.transportStatus = response.status;
    await store.setJSON(`attempts/${randomUUID()}`, observation);
    return response;
  };
}
