// TEMPORARY (R1): finds which client-IP header Render's edge overwrites, so
// TRUSTED_CLIENT_IP_HEADER can be set from evidence. Remove after that.
// Never logs an address: each entry is classified, and equal values are
// recognisable only through a per-process salted fingerprint.
import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";

const candidates = [
  "x-forwarded-for",
  "true-client-ip",
  "cf-connecting-ip",
  "x-real-ip",
  "x-client-ip",
  "forwarded",
] as const;
const salt = randomBytes(16);

/** Test addresses come from the reserved documentation range 203.0.113.0/24. */
function classify(value: string) {
  if (!isIP(value)) return "invalid";
  if (value.startsWith("203.0.113.")) return "sentinel";
  if (
    /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(
      value,
    ) ||
    /^(::1$|f[cd]|fe80)/i.test(value)
  )
    return "private";
  return "public";
}

export function clientIPProbe(headers: Headers, key: Buffer = salt) {
  const fingerprint = (value: string) =>
    createHash("sha256").update(key).update(value).digest("hex").slice(0, 8);
  return Object.fromEntries(
    candidates.map((name) => {
      const raw = headers.get(name);
      if (raw === null) return [name, null];
      const entries =
        name === "forwarded"
          ? [...raw.matchAll(/for="?\[?([^\]";,]+)/gi)].map((m) => m[1])
          : raw.split(",");
      return [
        name,
        entries.slice(0, 8).map((entry) => {
          const value = entry.trim();
          const kind = classify(value);
          return kind === "invalid"
            ? { kind }
            : { kind, id: fingerprint(value) };
        }),
      ];
    }),
  );
}

export function logClientIPProbe(request: Request) {
  if (
    process.env.APP_ENV !== "staging" ||
    process.env.VIZHA_CLIENT_IP_PROBE !== "true"
  )
    return;
  try {
    console.log(
      JSON.stringify({
        event: "client_ip.probe",
        timestamp: new Date().toISOString(),
        headers: clientIPProbe(request.headers),
      }),
    );
  } catch {}
}
