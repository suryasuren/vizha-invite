import { UpcomingTemplates } from "../UpcomingTemplates";

const title = "Video Template";
export const metadata = { title: `${title} — Vizha Invites` };
export const dynamic = "force-dynamic";

export default function VideoTemplatesPage() {
  return <UpcomingTemplates title={title} image="/login/reel.webp" />;
}
