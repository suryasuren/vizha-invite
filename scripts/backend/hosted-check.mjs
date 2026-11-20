import { mkdir, writeFile } from "node:fs/promises";
import { probeHostedEdge } from "./hosted-edge-probes.mjs";

const report = "performance-results/hosted/read-only.json";
await mkdir("performance-results/hosted", { recursive: true });
await writeFile(report, JSON.stringify({ status: "INCOMPLETE" }));
const result = await probeHostedEdge(process.argv[2]);
await writeFile(report, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
if (result.status !== "PASS") process.exitCode = 1;
