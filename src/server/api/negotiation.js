/** JSON is the only representation for version 1; a more specific q=0 wins. */
export function acceptsJSON(value) {
  if (value === null || value.trim() === "") return true;
  let specificity = -1;
  let quality = 0;
  for (const range of value.split(",")) {
    const [rawType, ...parameters] = range.trim().toLowerCase().split(";");
    const type = rawType.trim();
    const rank =
      type === "application/json"
        ? 2
        : type === "application/*"
          ? 1
          : type === "*/*"
            ? 0
            : -1;
    if (rank < 0) continue;
    let q = 1;
    let hasQuality = false;
    let supported = true;
    for (const parameter of parameters) {
      const part = parameter.trim();
      if (!/^q\s*=/.test(part)) {
        // This representation has no media-type parameters.
        supported = false;
        continue;
      }
      const number = /^q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.exec(part)?.[1];
      if (number === undefined || hasQuality) {
        supported = false;
        break;
      }
      hasQuality = true;
      q = Number(number);
    }
    if (!supported) q = 0;
    if (rank > specificity) {
      specificity = rank;
      quality = q;
    } else if (rank === specificity) quality = Math.max(quality, q);
  }
  return quality > 0;
}

export function negotiationFailure(request, representation = "json") {
  if (!(request instanceof Request)) return null;
  const version = request.headers.get("x-api-version");
  if (version !== null && version !== "1")
    return {
      status: 400,
      code: "UNSUPPORTED_API_VERSION",
      error: "This API version is not supported. Please reload the page.",
    };
  if (representation === "json" && !acceptsJSON(request.headers.get("accept")))
    return {
      status: 406,
      code: "NOT_ACCEPTABLE",
      error: "This endpoint returns application/json.",
    };
  return null;
}
