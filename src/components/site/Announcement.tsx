import Link from "next/link";
import { requestSiteLanguage } from "@/server/site-language";

export async function Announcement({
  video = false,
}: { video?: boolean } = {}) {
  const { language, t } = await requestSiteLanguage();
  return (
    <>
      <div
        className="announcement vz-announcement"
        role="region"
        aria-label={t.announcement.browse}
        lang={language}
      >
        <p>
          {video ? (
            <span lang="en">
              Watch previews of our invitation films.{" "}
            </span>
          ) : (
            `${t.announcement.text} `
          )}
          <Link href="/e-invitations/">
            {t.announcement.browse} <span aria-hidden="true">→</span>
          </Link>
        </p>
      </div>
    </>
  );
}
