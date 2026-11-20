import { readFile, writeFile } from "node:fs/promises";
import { allPassed, evaluateLighthouse } from "./checks.mjs";
const phase = process.env.AUDIT_PHASE || "optimized";
const reports = JSON.parse(
  await readFile(`performance-results/${phase}/lighthouse/summary.json`),
);
const results = evaluateLighthouse(reports);
await writeFile(
  "performance-results/budgets.json",
  JSON.stringify(results, null, 2),
);
console.table(results);
if (!allPassed(results)) process.exitCode = 1;
