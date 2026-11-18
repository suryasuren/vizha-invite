import { readFile, writeFile, mkdir } from "node:fs/promises";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { allPassed } from "./checks.mjs";
const baseline = process.env.BASELINE_PHASE || "baseline",
  migrated = process.env.AUDIT_PHASE || "optimized";
const root = "performance-results",
  before = JSON.parse(await readFile(`${root}/${baseline}/report.json`)),
  after = JSON.parse(await readFile(`${root}/${migrated}/report.json`)),
  results = [];
await mkdir(`${root}/diff`, { recursive: true });
for (const old of before.pages) {
  const next = after.pages.find((p) => p.slug === old.slug);
  for (const name of old.screenshots) {
    if (!next?.screenshots.includes(name)) {
      results.push({
        name,
        status: "NOT TESTED",
        reason: "Missing matching screenshot",
      });
      continue;
    }
    const a = PNG.sync.read(await readFile(`${root}/${baseline}/${name}`)),
      b = PNG.sync.read(await readFile(`${root}/${migrated}/${name}`));
    if (a.width !== b.width || a.height !== b.height) {
      results.push({
        name,
        status: "FAIL",
        reason: "Dimensions differ",
        before: [a.width, a.height],
        after: [b.width, b.height],
      });
      continue;
    }
    const diff = new PNG({ width: a.width, height: a.height });
    const changed = pixelmatch(a.data, b.data, diff.data, a.width, a.height, {
      threshold: 0,
      includeAA: true,
    });
    if (changed) await writeFile(`${root}/diff/${name}`, PNG.sync.write(diff));
    results.push({
      name,
      status: changed ? "FAIL" : "PASS",
      changedPixels: changed,
      totalPixels: a.width * a.height,
      ratio: changed / (a.width * a.height),
    });
  }
}
await writeFile(
  `${root}/visual-comparison.json`,
  JSON.stringify(results, null, 2),
);
console.log(
  JSON.stringify(
    {
      total: results.length,
      pass: results.filter((r) => r.status === "PASS").length,
      differences: results.filter((r) => r.status !== "PASS"),
    },
    null,
    2,
  ),
);
if (!allPassed(results)) process.exitCode = 1;
