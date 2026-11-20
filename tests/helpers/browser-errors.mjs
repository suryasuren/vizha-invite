export function expectedGuestResponse(url, status, origin) {
  try {
    const target = new URL(url);
    return (
      status === 401 &&
      target.origin === origin &&
      target.pathname === "/api/cart/"
    );
  } catch {
    return false;
  }
}

export function watchBrowserErrors(page, origin, errors) {
  const pending = new Set();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      !expectedGuestResponse(response.url(), response.status(), origin)
    )
      errors.push(`${response.status()} ${response.url()}`);
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    // Chrome logs expected guest cart rejection; JS errors at the same URL still fail.
    if (
      expectedGuestResponse(message.location().url, 401, origin) &&
      /^Failed to load resource:.*\b401\b/.test(message.text())
    )
      return;
    const index = errors.length;
    const summary = `${message.text()} ${message.location().url}`;
    errors.push(summary);
    // Firefox renders Error arguments as JSHandle@object. Retain the original
    // entry immediately, then enrich it before a report is finalized.
    const detail = Promise.all(
      message
        .args()
        .map((arg) =>
          arg
            .evaluate((value) =>
              value instanceof Error
                ? `${value.name}: ${value.message}\n${value.stack || ""}`
                : "",
            )
            .catch(() => ""),
        ),
    ).then((values) => {
      if (errors[index] === summary && values.some(Boolean))
        errors[index] = `${summary}\n${values.filter(Boolean).join("\n")}`;
    });
    pending.add(detail);
    void detail.finally(() => pending.delete(detail));
  });
  return async () => {
    await Promise.all([...pending]);
  };
}
