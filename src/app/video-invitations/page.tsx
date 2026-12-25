import Link from "next/link";
import type { Metadata, Viewport } from "next";
import { PageSurface } from "@/components/PageSurface";
import { SiteShell } from "@/components/site/SiteShell";
import { VideoCatalogue } from "@/features/storefront/VideoCatalogue";
import styles from "@/features/storefront/VideoCatalogue.module.css";
import { pageMetadata } from "@/lib/site-metadata";
import { readyBackend } from "@/server/runtime";
import { templateStorage } from "@/server/admin/storage";
import { publicVideos } from "@/server/commerce/video-catalogue";

export const metadata: Metadata = pageMetadata("/video-invitations/", {
  title: "Video invitations — Vizha Invites",
  description:
    "Explore portrait video invitations for South Indian celebrations. Watch samples with music, event details and animated lettering.",
});
export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#F3E9DF" };

async function catalogue(page: number) {
  const { pool, config } = await readyBackend();
  const storage = templateStorage(config, "video");
  try {
    return await publicVideos(pool, storage.scope, page);
  } finally {
    storage.close();
  }
}
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const raw = (await searchParams).page;
  const page =
    typeof raw === "string" && /^[1-9]\d{0,4}$/.test(raw) ? Number(raw) : 1;
  const data = await catalogue(page).catch(() => null);
  return (
    <PageSurface
      feature="storefront"
      styles={[
        "/styles.css",
        "/assets/storefront.css",
        "/assets/premium.css",
        "/assets/catalogue-gallery.css",
      ]}
    >
      <SiteShell
        active="/video-invitations/"
        showHeader
        skipLabel="Skip to videos"
      >
        <main id="main" className={styles.page}>
          <div className={styles.inner}>
            {data?.items.length ? (
              <>
                <h1
                  className={
                    data.items.length === 1 ? styles.single : undefined
                  }
                >
                  Video invitations
                </h1>
                <VideoCatalogue items={data.items} />
                {(page > 1 || data.more) && (
                  <nav aria-label="Video pages" className={styles.pages}>
                    {page > 1 && (
                      <Link href={"/video-invitations/?page=" + (page - 1)}>
                        Previous
                      </Link>
                    )}
                    {data.more && (
                      <Link href={"/video-invitations/?page=" + (page + 1)}>
                        Next
                      </Link>
                    )}
                  </nav>
                )}
              </>
            ) : (
              <section className={styles.empty}>
                <img src="/login/reel.webp" alt="" width="300" height="200" />
                <h1>Video invitations</h1>
                {!data ? (
                  <>
                    <p role="alert">We couldn’t load the videos right now.</p>
                    <a
                      className="ec-browse"
                      href={"/video-invitations/?page=" + page}
                    >
                      Try again
                    </a>
                  </>
                ) : page > 1 ? (
                  <>
                    <p>No more videos on this page.</p>
                    <Link className="ec-browse" href="/video-invitations/">
                      Back to videos
                    </Link>
                  </>
                ) : (
                  <>
                    <p>There are no video invitations to preview yet.</p>
                    <Link className="ec-browse" href="/e-invitations/">
                      Browse e-invitations
                    </Link>
                  </>
                )}
              </section>
            )}
          </div>
        </main>
      </SiteShell>
    </PageSurface>
  );
}
