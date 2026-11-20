export const archiveLimit = 300 * 1024 * 1024;
export const archiveRetentionDays = 30;
export const downloadLifetimeSeconds = 60;
export const deliveryStorageEndpoint =
  "https://53adb7a91d7eea63eade9d192c0d908c.r2.cloudflarestorage.com";
export const deliveryItemId = (value) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);

export function deliveryArchiveConfig(
  environment,
  role,
  env = process.env,
  now = Date.now(),
) {
  if (
    !["staging", "production"].includes(environment) ||
    !["reader", "writer"].includes(role)
  )
    throw Error("Invalid private delivery storage role.");
  const prefix = `${environment.toUpperCase()}_DELIVERY_ARCHIVE_`;
  const value = (key) => env[prefix + key]?.trim() || "";
  if (value("ENABLED") !== "true")
    throw Error("Private delivery downloads are not enabled.");
  const rolePrefix = role.toUpperCase() + "_";
  const accessKeyId = value(rolePrefix + "ACCESS_KEY_ID");
  const secretAccessKey = value(rolePrefix + "SECRET_ACCESS_KEY");
  const expires = Date.parse(value(rolePrefix + "EXPIRES_AT"));
  const other = role === "reader" ? "WRITER_" : "READER_";
  if (
    !/^[a-f0-9]{32}$/i.test(accessKeyId) ||
    !/^[a-f0-9]{64}$/i.test(secretAccessKey) ||
    !Number.isFinite(expires) ||
    expires <= now + 60000 ||
    accessKeyId === value(other + "ACCESS_KEY_ID") ||
    Object.entries(env).some(
      ([key, val]) =>
        key.startsWith("NEXT_PUBLIC_") &&
        key.includes("DELIVERY_ARCHIVE") &&
        val,
    )
  )
    throw Error("Private delivery credentials are unavailable.");
  const otherEnvironment = environment === "staging" ? "PRODUCTION" : "STAGING";
  for (const kind of ["READER", "WRITER"])
    if (
      accessKeyId ===
      env[`${otherEnvironment}_DELIVERY_ARCHIVE_${kind}_ACCESS_KEY_ID`]
    )
      throw Error("Delivery environments require separate credentials.");
  return {
    bucket: `vizha-private-deliveries-${environment}`,
    endpoint: deliveryStorageEndpoint,
    credentials: { accessKeyId, secretAccessKey },
    expires,
  };
}

export function deliveryArchiveCredentialStatus(
  environment,
  role = "reader",
  env = process.env,
  now = Date.now(),
) {
  const enabled =
    env[`${environment.toUpperCase()}_DELIVERY_ARCHIVE_ENABLED`] === "true";
  if (!enabled)
    return {
      enabled: false,
      usable: false,
      rotationDue: false,
      expiresAt: null,
    };
  try {
    const config = deliveryArchiveConfig(environment, role, env, now);
    return {
      enabled: true,
      usable: true,
      rotationDue: config.expires - now <= 7 * 86400000,
      expiresAt: new Date(config.expires).toISOString(),
    };
  } catch {
    return { enabled: true, usable: false, rotationDue: true, expiresAt: null };
  }
}
