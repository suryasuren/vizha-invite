// Sections that are not available yet. Their links (header, menu, footer and
// format cards) show a short informational toast instead of navigating.
const messages: Record<string, string> = {
  printed: "Printed cards are coming soon. Explore our e-invitations for now.",
  videos: "Video invites are coming soon. Explore our e-invitations for now.",
  "web-invites":
    "Wedding websites are coming soon. Explore our e-invitations for now.",
  "video-3d":
    "3D video invites are coming soon. Explore our e-invitations for now.",
  "walk-in":
    "3D walk-in invitations are coming soon. Explore our e-invitations for now.",
};

export function comingSoonMessage(view: string | undefined) {
  return view && Object.hasOwn(messages, view) ? messages[view] : null;
}
