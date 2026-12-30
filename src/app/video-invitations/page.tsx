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
          <header className="ec-hero">
            <span className="ec-hero-foliage ec-hero-foliage-left" aria-hidden="true" />
            <span className="ec-hero-foliage ec-hero-foliage-right" aria-hidden="true" />
            <svg className="ec-hero-wave" viewBox="0 0 680 200" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="ec-wave-fill" x1="0" y1="1" x2="1" y2="0">
                  <stop stopColor="#fcf8f4" />
                  <stop offset=".55" stopColor="#f6e7d9" />
                  <stop offset="1" stopColor="#fdfaf8" />
                </linearGradient>
              </defs>
              <path d="M0 200C200 200 225 170 310 98S425 71 482 42S558-6 680 21V200Z" fill="url(#ec-wave-fill)" />
            </svg>
            <div className="ec-hero-inner">
              <img className="ec-hero-lotus" src="/login/reel.webp" alt="" width="960" height="640" />
              <div className="ec-intro">
                <h1 id="collection-title">Video invitations</h1>
                <p>Invitation films for every celebration.</p>
              </div>
            </div>
          </header>
          <div className={`${styles.inner} container`}>
            {data?.items.length ? (
              <>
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
