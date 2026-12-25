"use client";
import { VideoCover, useVideoPreview } from "./VideoPreview";
import type { VideoListing } from "@/server/commerce/video-catalogue";
import styles from "./VideoCatalogue.module.css";

const price = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
export function VideoCatalogue({ items }: { items: VideoListing[] }) {
  const { play, viewer } = useVideoPreview();
  return (
    <>
      <div className={styles.grid}>
        {items.map((item) => (
          <article key={item.id} className={styles.card}>
            <button
              className={styles.poster}
              type="button"
              aria-label={"Preview and personalise " + item.title}
              onClick={() => {
                play(item);
              }}
            >
              <VideoCover item={item} />
            </button>
            <div className={styles.details}>
              <p>{item.category} · English</p>
              <h2>{item.title}</h2>
              <strong>{price.format(item.price / 100)}</strong>
            </div>
          </article>
        ))}
      </div>
      {viewer}
    </>
  );
}
