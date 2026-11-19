import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { access, mkdir, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const execute = promisify(execFile);
const output = "performance-results/security/current";
await mkdir(output, { recursive: true });
let executable = process.env.SEMGREP_BINARY || "semgrep";
if (!process.env.SEMGREP_BINARY) {
  try {
    await access(".local/security-tools/bin/semgrep");
    executable = resolve(".local/security-tools/bin/semgrep");
  } catch {}
}
const env = {
  ...process.env,
  SEMGREP_SEND_METRICS: "off",
  SEMGREP_ENABLE_VERSION_CHECK: "0",
};
delete env.SEMGREP_APP_TOKEN;
async function scan(name, targets, configs, expectedFailure = false) {
  await writeFile(
    `${output}/${name}.json`,
    JSON.stringify({ status: "INCOMPLETE" }),
  );
  const args = [
    "scan",
    ...configs.flatMap((file) => ["--config", file]),
    "--metrics",
    "off",
    "--disable-version-check",
    "--no-git-ignore",
    "--strict",
    "--error",
    "--max-target-bytes",
    "20000000",
    "--exclude",
    "src/features/studio/vendor/**",
    "--exclude",
    "**/node_modules/**",
    "--json",
    ...targets,
  ];
  let result,
    exitCode = 0;
  try {
    result = await execute(executable, args, {
      env,
      timeout: 180000,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    exitCode = error.code;
    result = error;
  }
  if (!result.stdout) {
    if (expectedFailure)
      console.error("Scanner fixture startup failed", {
        exitCode,
        diagnostic: String(result.stderr || "").slice(0, 4000),
      });
    throw Error(`Security scanner did not produce a report: ${name}`);
  }
  const report = JSON.parse(result.stdout);
  const findings = (report.results || []).map((row) => ({
    rule: row.check_id.split(".").at(-1),
    path: row.path,
    line: row.start.line,
  }));
  const summary = {
    status: "FAIL",
    scannedFiles: report.paths?.scanned || [],
    findings,
    errors: (report.errors || []).map((row) => ({
      type: row.type,
      path: row.path,
    })),
  };
  const passed = expectedFailure
    ? exitCode === 1 && findings.length > 0
    : exitCode === 0 && findings.length === 0;
  if (passed && !summary.errors.length && summary.scannedFiles.length)
    summary.status = "PASS";
  await writeFile(`${output}/${name}.json`, JSON.stringify(summary, null, 2));
  if (summary.status !== "PASS")
    throw Error(`Security scan failed: ${name}. See the redacted report.`);
  return summary;
}
const fixtures = await scan(
  "scanner-regression",
  [".semgrep/security.js", ".semgrep/security.txt"],
  [".semgrep/security.yml", ".semgrep/secrets.yml"],
  true,
);
for (const rule of [
  "no-disabled-tls-verification",
  "no-dynamic-code-execution",
  "request-data-in-sql",
  "url-data-in-html",
  "request-data-in-shell",
  "no-private-key-material",
  "no-live-service-secrets",
])
  if (!fixtures.findings.some((row) => row.rule === rule)) {
    fixtures.status = "FAIL";
    await writeFile(
      `${output}/scanner-regression.json`,
      JSON.stringify(fixtures, null, 2),
    );
    throw Error(`Security rule failed its positive fixture: ${rule}`);
  }
const source = await scan(
  "sast",
  ["src", "scripts", "netlify/functions"],
  [".semgrep/security.yml", ".semgrep/secrets.yml"],
);
for (const root of ["src", "scripts", "netlify/functions"])
  for (const file of await readdir(root, { recursive: true })) {
    const path = `${root}/${file}`;
    if (
      /\.(js|mjs|ts|mts|tsx)$/.test(file) &&
      !file.split("/").includes("node_modules") &&
      !path.startsWith("src/features/studio/vendor/") &&
      !source.scannedFiles.includes(path)
    ) {
      source.status = "FAIL";
      await writeFile(`${output}/sast.json`, JSON.stringify(source, null, 2));
      throw Error(`Owned source was omitted by the security scanner: ${path}`);
    }
  }
if (process.argv.includes("--public")) {
  const build = process.env.VIZHA_SECURITY_BUILD_DIRECTORY || ".next";
  if (![".next", ".next-quality-test", ".next-backend-test"].includes(build))
    throw Error("Expected a supported local build directory.");
  await access(`${build}/static`);
  await scan(
    "public-secrets",
    ["public", `${build}/static`],
    [".semgrep/secrets.yml"],
  );
}
console.log(
  JSON.stringify({
    status: "PASS",
    sourceFiles: source.scannedFiles.length,
    rulesVerified: 7,
    scope:
      "focused local rules; no cloud upload; not a comprehensive penetration test",
  }),
);
