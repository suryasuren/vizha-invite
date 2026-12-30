"use client";
import { useMemo, useState } from "react";
import { VideoCover, useVideoPreview } from "./VideoPreview";
import type { VideoListing } from "@/server/commerce/video-catalogue";
import styles from "./VideoCatalogue.module.css";

const price = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});
export function VideoCatalogue({ items }: { items: VideoListing[] }) {
  const { play, viewer } = useVideoPreview();
  const [category, setCategory] = useState("all");
  const categories = useMemo(
    () => [...new Set(items.map((item) => item.category))],
    [items],
  );
  const visible =
    category === "all"
      ? items
      : items.filter((item) => item.category === category);
  return (
    <>
      <div className="collection-toolbar">
        <div
          className="filter-tabs"
          role="group"
          aria-label="Filter videos by occasion"
        >
          <button
            type="button"
            aria-pressed={category === "all"}
            onClick={() => setCategory("all")}
          >
            <span>All designs</span>
            <span className="ec-tab-count">{items.length}</span>
          </button>
          {categories.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
            >
              <span>{name}</span>
              <span className="ec-tab-count">
                {items.filter((item) => item.category === name).length}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className={styles.grid} aria-live="polite">
        {visible.map((item) => (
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
              <p>{item.category} · All languages</p>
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
