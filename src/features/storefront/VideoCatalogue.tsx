"use client";
import { useEffect, useMemo, useState } from "react";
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
  useEffect(() => {
    const editId = new URLSearchParams(window.location.search).get("edit");
    const item = items.find((video) => video.id === editId);
    if (!item) return;
    const cartItemId = new URLSearchParams(window.location.search).get("cartItem");
    const controller = new AbortController();
    void fetch("/api/cart/", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load the saved invitation.");
        return (await response.json()) as {
          items?: Array<{
            id: string;
            origin?: string;
            videoId?: string;
            fields?: Record<string, string>;
            language?: "en" | "ta" | "hi" | "te" | "kn" | "ml";
            fontStyle?: string;
          }>;
        };
      })
      .then((cart) => {
        if (controller.signal.aborted) return;
        const saved = cart.items?.find(
          (entry) =>
            (!cartItemId || entry.id === cartItemId) &&
            entry.origin === "video" &&
            entry.videoId === item.id,
        );
        play(
          item,
          saved
            ? {
                fields: saved.fields ?? {},
                language: saved.language,
                fontStyle: saved.fontStyle,
              }
            : undefined,
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) play(item);
      });
    return () => controller.abort();
  }, [items, play]);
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
