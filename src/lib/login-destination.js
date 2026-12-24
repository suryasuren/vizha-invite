export function isAdminLogin(pathname) {
  return pathname === "/admin/login/" || pathname === "/admin/login";
}

export function isInvitationDownload(value) {
  return (
    typeof value === "string" &&
    /^\/downloads\/invitations\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/$/.test(
      value,
    )
  );
}

export function loginDestination(value, fallback = "/") {
  return typeof value === "string" &&
    (["/", "/cart/", "/account/"].includes(value) ||
      isInvitationDownload(value))
    ? value
    : fallback;
}
