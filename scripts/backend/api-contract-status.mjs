import { readFile, stat } from "node:fs/promises";
import { pathToFileURL } from "node:url";

/** Inspect a bounded operator export without reproducing its private contents. */
export function inspectContractLogs(source, since, until) {
  const from = Date.parse(since);
  const to = Date.parse(until);
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    to <= from ||
    to - from > 86400000
  )
    throw new Error("Supply a valid monitoring window of at most 24 hours.");
  const seen = new Map();
  let malformed = 0;
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event;
    try {
      const entry = JSON.parse(line);
      if (typeof entry.message === "string") {
        const start = entry.message.indexOf('{"event":');
        if (start === -1) continue;
        event = JSON.parse(entry.message.slice(start).trim());
      } else event = entry;
    } catch {
      malformed++;
      continue;
    }
    if (!["request.completed", "request.error"].includes(event?.event))
      continue;
    const time = Date.parse(event.timestamp);
    if (
      !Number.isFinite(time) ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        event.requestId || "",
      )
    ) {
      malformed++;
      continue;
    }
    if (time < from || time > to) continue;
    const failed = event.failure === "response_contract_invalid";
    seen.set(event.requestId, Boolean(seen.get(event.requestId)) || failed);
  }
  const failures = [...seen.values()].filter(Boolean).length;
  return {
    status: failures ? "FAIL" : malformed || !seen.size ? "INCOMPLETE" : "PASS",
    window: {
      since: new Date(from).toISOString(),
      until: new Date(to).toISOString(),
    },
    observedRequests: seen.size,
    responseContractFailures: failures,
    malformedLines: malformed,
    scope:
      "Response-contract events in the supplied log export only; log delivery completeness, continuous collection and other API failures require separate checks.",
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    if (process.argv.length !== 5) throw Error("Invalid arguments.");
    const [path, since, until] = process.argv.slice(2);
    const info = await stat(path);
    if (!info.isFile() || info.size > 16 * 1024 * 1024)
      throw Error("Invalid log export.");
    const result = inspectContractLogs(
      await readFile(path, "utf8"),
      since,
      until,
    );
    console.log(JSON.stringify(result, null, 2));
    if (result.status !== "PASS") process.exitCode = 1;
  } catch {
    console.error(
      JSON.stringify({
        status: "INCOMPLETE",
        message:
          "Provide a readable JSON Lines log export (maximum 16 MiB) and an ISO start/end window of at most 24 hours.",
      }),
    );
    process.exitCode = 1;
  }
}
