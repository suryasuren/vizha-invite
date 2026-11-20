/** Only immutable public artwork on this project's storage origin can reach the renderer. */
export function trustedRenderAsset(asset, projectRef) {
  if (
    !/^[a-z]{20}$/.test(projectRef || "") ||
    !asset ||
    typeof asset !== "object"
  )
    return false;
  if (
    !Number.isSafeInteger(asset.bytes) ||
    asset.bytes < 1 ||
    asset.bytes > 10 * 1024 * 1024 ||
    !/^[a-f0-9]{64}$/.test(asset.sha256 || "") ||
    !["image/webp", "font/woff2"].includes(asset.mimeType)
  )
    return false;
  if (typeof asset.url !== "string" || /[%\\]/.test(asset.url)) return false;
  try {
    const url = new URL(asset.url);
    return (
      url.origin === `https://${projectRef}.supabase.co` &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      /^\/storage\/v1\/object\/public\/catalogue-assets-public\/[A-Za-z0-9/_-]+\.(webp|woff2)$/.test(
        url.pathname,
      )
    );
  } catch {
    return false;
  }
}
