import tls from "node:tls";
import { mkdir, writeFile } from "node:fs/promises";
import { hostedOrigin } from "../probes/hosted-edge-probes.mjs";

function checkPeer(host, version) {
  return new Promise((resolve) => {
    let finished = false;
    const socket = tls.connect({
      host,
      port: 443,
      servername: host,
      rejectUnauthorized: true,
      minVersion: version,
      maxVersion: version,
    });
    const timer = setTimeout(
      () => socket.destroy(new Error("TLS_PROBE_TIMEOUT")),
      15000,
    );
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket.destroy();
      resolve({ host, requestedVersion: version, ...result });
    }
    socket.once("error", (error) =>
      finish({ status: "FAIL", error: error.code || error.name }),
    );
    socket.once("secureConnect", () => {
      const certificate = socket.getPeerCertificate();
      finish({
        status: socket.authorized ? "PASS" : "FAIL",
        certificateAuthorized: socket.authorized,
        negotiatedVersion: socket.getProtocol(),
        cipher: socket.getCipher().standardName,
        validFrom: certificate.valid_from,
        validTo: certificate.valid_to,
        issuer: certificate.issuer?.CN,
        fingerprint256: certificate.fingerprint256,
      });
    });
  });
}

const reportPath = "performance-results/hosted/tls.json";
await mkdir("performance-results/hosted", { recursive: true });
await writeFile(reportPath, JSON.stringify({ status: "INCOMPLETE" }) + "\n");
try {
  const inputs = process.argv.slice(2);
  if (!inputs.length) throw Error("Missing origins");
  const origins = inputs.map(hostedOrigin);
  if (origins.some((origin) => origin.port || origin.hostname.startsWith("[")))
    throw Error("Expected standard HTTPS hostnames");
  const checks = [];
  for (const host of new Set(origins.map((origin) => origin.hostname)))
    for (const version of ["TLSv1.2", "TLSv1.3"])
      checks.push(await checkPeer(host, version));
  const report = {
    status: checks.every((check) => check.status === "PASS") ? "PASS" : "FAIL",
    checkedAt: new Date().toISOString(),
    scope:
      "Read-only TLS 1.2/1.3 compatibility and certificate verification for the supplied HTTPS hosts. No HTTP payloads, cookies or provider actions. Legacy-protocol rejection, internal service connections and renewal operations require separate evidence.",
    checks,
  };
  await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
} catch {
  await writeFile(
    reportPath,
    JSON.stringify({
      status: "FAIL",
      error:
        "TLS check could not complete. Supply HTTPS origins without credentials, paths, query strings or nonstandard ports.",
    }) + "\n",
  );
  console.error("TLS check failed; see " + reportPath);
  process.exitCode = 1;
}
