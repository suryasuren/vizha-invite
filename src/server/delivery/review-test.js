// This temporary testing flow is deliberately unavailable on deployed sites.
export function reviewTestEnabled(env = process.env) {
  return (
    env.NODE_ENV === "development" &&
    env.ENABLE_REVIEW_EMAIL_TEST === "true" &&
    (env.EMAIL_DELIVERY_MODE || "test") === "test"
  );
}

export function localReviewRequest(request, env = process.env) {
  if (!reviewTestEnabled(env)) return false;
  const url = new URL(request.url);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return false;
  // Next's dev server can normalize request.url to localhost when the browser
  // used 127.0.0.1. Match the browser Origin against the actual Host header.
  const host = request.headers.get("host") || url.host;
  let origin;
  try {
    origin = new URL(request.headers.get("origin"));
  } catch {
    return false;
  }
  return (
    ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname) &&
    origin.host === host &&
    origin.protocol === url.protocol &&
    request.headers.get("content-type")?.split(";")[0] === "application/json"
  );
}

export function validateReviewPayload(body) {
  if (
    !body ||
    typeof body.customerName !== "string" ||
    !body.customerName.trim() ||
    body.customerName.length > 150
  )
    throw new Error("Save your contact details before reviewing the order.");
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 5)
    throw new Error(
      "Review between one and five invitations at a time for this email test.",
    );
  const ids = new Set();
  for (const item of body.items) {
    if (
      !item ||
      !/^[a-zA-Z0-9-]{1,80}$/.test(item.id) ||
      ids.has(item.id) ||
      !Number.isSafeInteger(item.design) ||
      !["studio", "basic"].includes(item.origin)
    )
      throw new Error(
        "A saved invitation is invalid. Reopen it and add it to your cart again.",
      );
    ids.add(item.id);
  }
  // Explicitly discard any client-supplied recipient, sender or paid status.
  return { customerName: body.customerName.trim(), items: body.items };
}

export async function readReviewPayload(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("No invitations were provided.");
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 12 * 1024 * 1024) {
        await reader.cancel();
        throw new Error(
          "The invitation data is too large for this local email test.",
        );
      }
      chunks.push(Buffer.from(value));
    }
    return validateReviewPayload(
      JSON.parse(Buffer.concat(chunks).toString("utf8")),
    );
  } finally {
    reader.releaseLock();
  }
}
