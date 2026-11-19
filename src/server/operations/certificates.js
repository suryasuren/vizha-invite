import tls from "node:tls";

/**
 * Inspect only operator-configured HTTPS origins; no HTTP payload or credentials.
 * @param {string[]} origins
 * @param {{connect?: typeof tls.connect, now?: number, timeoutMs?: number, signal?: AbortSignal}} [options]
 */
export async function inspectCertificates(
  origins,
  { connect = tls.connect, now = Date.now(), timeoutMs = 5000, signal } = {},
) {
  if (
    !Array.isArray(origins) ||
    !origins.length ||
    origins.length > 8 ||
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 5000
  )
    throw new TypeError("Invalid certificate inspection policy.");
  const hosts = [
    ...new Set(
      origins.map((value) => {
        const url = new URL(value);
        if (
          url.protocol !== "https:" ||
          url.port ||
          url.username ||
          url.password ||
          url.search ||
          url.hash ||
          url.pathname !== "/" ||
          !/^[a-z0-9.-]+$/.test(url.hostname)
        )
          throw new TypeError("Expected a credential-free HTTPS origin.");
        return url.hostname;
      }),
    ),
  ];
  const checks = await Promise.all(
    hosts.map(
      (host) =>
        new Promise((resolve) => {
          let socket;
          let settled = false;
          let timer;
          const finish = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            signal?.removeEventListener("abort", cancel);
            socket?.destroy();
            resolve({ host, ...result });
          };
          const cancel = () =>
            finish({ status: "FAIL", reason: "INSPECTION_CANCELLED" });
          if (signal?.aborted) return cancel();
          signal?.addEventListener("abort", cancel, { once: true });
          timer = setTimeout(
            () => finish({ status: "FAIL", reason: "HANDSHAKE_TIMEOUT" }),
            timeoutMs,
          );
          try {
            socket = connect({
              host,
              port: 443,
              servername: host,
              rejectUnauthorized: true,
              minVersion: "TLSv1.2",
            });
            socket.once("error", () =>
              finish({
                status: "FAIL",
                reason: "CERTIFICATE_OR_TRANSPORT_FAILURE",
              }),
            );
            socket.once("secureConnect", () => {
              const expires = Date.parse(socket.getPeerCertificate().valid_to);
              const protocol = socket.getProtocol();
              const remainingDays = Math.floor((expires - now) / 86400000);
              const healthy =
                socket.authorized &&
                ["TLSv1.2", "TLSv1.3"].includes(protocol) &&
                Number.isFinite(expires) &&
                remainingDays > 14;
              finish({
                status: healthy ? "PASS" : "FAIL",
                certificateAuthorized: Boolean(socket.authorized),
                protocol,
                expiresAt: Number.isFinite(expires)
                  ? new Date(expires).toISOString()
                  : null,
                remainingDays: Number.isFinite(remainingDays)
                  ? remainingDays
                  : null,
              });
            });
          } catch {
            finish({ status: "FAIL", reason: "INSPECTION_UNAVAILABLE" });
          }
        }),
    ),
  );
  return {
    status: checks.every((check) => check.status === "PASS") ? "PASS" : "FAIL",
    checkedAt: new Date(now).toISOString(),
    renewalWarningDays: 14,
    checks,
  };
}
