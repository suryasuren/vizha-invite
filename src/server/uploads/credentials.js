export function photoCredentialStatus(env = process.env, now = Date.now()) {
  const enabled = Boolean(
    env.PHOTO_R2_ACCESS_KEY_ID || env.PHOTO_R2_SECRET_ACCESS_KEY,
  );
  const expiry = Date.parse(env.PHOTO_R2_KEY_EXPIRES_AT || "");
  const valid =
    /^[a-f0-9]{32}$/.test(env.PHOTO_R2_ACCESS_KEY_ID || "") &&
    /^[a-f0-9]{64}$/.test(env.PHOTO_R2_SECRET_ACCESS_KEY || "") &&
    Number.isFinite(expiry);
  return {
    enabled,
    valid: enabled && valid,
    expired: enabled && (!valid || expiry <= now),
    rotationDue: enabled && (!valid || expiry - now <= 7 * 86400000),
    expiresAt: valid ? new Date(expiry).toISOString() : null,
  };
}
