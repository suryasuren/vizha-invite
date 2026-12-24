import { UpcomingTemplates } from "../UpcomingTemplates";

const title = "Web Invite Template";
export const metadata = { title: `${title} — Vizha Invites` };
export const dynamic = "force-dynamic";

export default function WebInviteTemplatesPage() {
  return <UpcomingTemplates title={title} image="/login/globe.webp" />;
}
