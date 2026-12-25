export const permissions = {
  upload: {
    label: "Upload",
    description: "Upload PSD files and video packages and prepare drafts.",
  },
  review: {
    label: "Review",
    description: "Check previews, translate text and approve translations.",
  },
  publish: {
    label: "Publish",
    description:
      "Preview and publish prepared invitations to the live catalogue.",
  },
} as const;

export type Permission = keyof typeof permissions;
export const permissionKeys = Object.keys(permissions) as Permission[];
export type TemplateRights = Record<Permission, boolean>;
export type AdminAccess = TemplateRights & { owner: boolean };
export type Member = TemplateRights & { email: string; version: string };
export const readOnly: TemplateRights = {
  upload: false,
  review: false,
  publish: false,
};
export function accessLabel(rights: TemplateRights) {
  return (
    permissionKeys
      .filter((key) => rights[key])
      .map((key) => permissions[key].label)
      .join(" · ") || "Read only"
  );
}
