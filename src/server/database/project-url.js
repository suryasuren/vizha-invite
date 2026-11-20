export function matchesSupabaseProject(value, projectRef) {
  if (!/^[a-z]{20}$/.test(projectRef || "")) return false;
  try {
    const url = new URL(value);
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      url.pathname !== "/postgres"
    )
      return false;
    return (
      url.hostname === `db.${projectRef}.supabase.co` ||
      (url.hostname.endsWith(".pooler.supabase.com") &&
        decodeURIComponent(url.username).endsWith(`.${projectRef}`) &&
        ["5432", "6543"].includes(url.port))
    );
  } catch {
    return false;
  }
}
