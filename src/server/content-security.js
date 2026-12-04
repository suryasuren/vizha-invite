/** @param {{nonce?: string, development?: boolean, storageProject?: string, admin?: boolean}} options */
export function contentSecurityPolicy({
  nonce,
  development = false,
  storageProject = "",
  admin = false,
} = {}) {
  if (nonce !== undefined && !/^[A-Za-z0-9+/]{22}==$/.test(nonce))
    throw Error("Invalid script nonce.");
  const storage = /^[a-z]{20}$/.test(storageProject)
    ? ` https://${storageProject}.supabase.co`
    : "";
  return [
    "default-src 'self'",
    nonce
      ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://checkout.razorpay.com${development ? " 'unsafe-eval'" : ""}`
      : "script-src 'none'",
    // Invitation artwork and the existing interface use dynamic inline styles.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.razorpay.com https://*.razorpay.in https://assets.vizhainvites.com${storage}`,
    `font-src 'self' data: blob:${storage}`,
    `connect-src 'self' https://*.razorpay.com https://*.razorpay.in https://assets.vizhainvites.com${storage}${development ? " ws:" : ""}`,
    `frame-src ${admin ? "'self' " : ""}https://*.razorpay.com https://*.razorpay.in`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ].join("; ");
}
