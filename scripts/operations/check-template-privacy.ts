// Operator-only check. R2 object credentials cannot inspect public domains.
// Keep the scoped Cloudflare read token out of the web process.
import nextEnv from "@next/env";
import { S3Client, ListObjectsV2Command } from "@aws-sdk/client-s3";
nextEnv.loadEnvConfig(process.cwd(), true);
if (!["staging", "production"].includes(process.env.APP_ENV || ""))
  throw Error("Select a deployment environment.");
const prefix = process.env.APP_ENV!.toUpperCase();
const endpoint = process.env[prefix + "_ADMIN_STORAGE_ENDPOINT"] || "";
const bucket = process.env[prefix + "_ADMIN_STORAGE_BUCKET"] || "";
const token = process.env[prefix + "_R2_AUDIT_TOKEN"];
const account =
  /^https:\/\/([a-f0-9]{32})\.r2\.cloudflarestorage\.com\/?$/.exec(
    endpoint,
  )?.[1];
if (!account || !/^[a-z0-9-]{3,63}$/.test(bucket))
  throw Error("Expected an R2 private bucket.");
const accessKeyId = process.env[prefix + "_ADMIN_STORAGE_ACCESS_KEY_ID"];
const secretAccessKey =
  process.env[prefix + "_ADMIN_STORAGE_SECRET_ACCESS_KEY"];
if (!accessKeyId || !secretAccessKey)
  throw Error("Missing private storage credentials.");
const client = new S3Client({
  endpoint,
  region: "auto",
  credentials: { accessKeyId, secretAccessKey },
  maxAttempts: 2,
});
try {
  const entries = await client.send(
    new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: "admin-templates/",
      MaxKeys: 10,
    }),
    { abortSignal: AbortSignal.timeout(60000) },
  );
  const key = entries.Contents?.find((o) =>
    /^admin-templates\/[a-f0-9-]{36}\/[0-9]+$/.test(o.Key || ""),
  )?.Key;
  if (!key) throw Error("No stored PSD available to check.");
  const path = "/" + bucket + "/" + key;
  const denied = await fetch(new URL(path, endpoint), {
    headers: { Range: "bytes=0-0" },
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  // R2 may reject an unsigned GET at the Authorization header check.
  // A generic 400 (e.g. malformed request) proves nothing about access.
  const error = denied.status === 400 ? await denied.text() : "";
  if (!denied.bodyUsed) await denied.body?.cancel();
  const missingAuthorization =
    error.includes("<Code>InvalidArgument</Code>") &&
    error.includes("<Message>Authorization</Message>");
  if (![401, 403].includes(denied.status) && !missingAuthorization)
    throw Error("Anonymous access denial could not be verified.");
  console.log("Anonymous R2 API read denied.");
  if (!token)
    throw Error(
      "Public domains unverified. Configure " +
        prefix +
        "_R2_AUDIT_TOKEN on the operator machine.",
    );
  async function domainSettings(kind: string) {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${bucket}/domains/${kind}`,
      {
        headers: { Authorization: "Bearer " + token },
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!res.ok) throw Error("Domain check unavailable.");
    const data = await res.json();
    if (!data?.success || !data.result)
      throw Error("Unexpected domain response.");
    return data.result;
  }
  const managed = await domainSettings("managed"),
    custom = await domainSettings("custom");
  if (
    managed.enabled !== false ||
    !Array.isArray(custom.domains) ||
    custom.domains.length !== 0
  )
    throw Error(
      "Review R2 public domain settings before accepting private sources.",
    );
  console.log("Managed domain disabled and no custom domains configured.");
} finally {
  client.destroy();
}
