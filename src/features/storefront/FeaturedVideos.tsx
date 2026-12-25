"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { BrowserScope } from "@/lib/browser-scope";
import { initializeTabIndicator } from "@/lib/tab-indicator";
import { siteMessages, type SiteLanguage } from "@/lib/site-language";
import type { FeaturedVideo } from "@/server/commerce/video-catalogue";
import { VideoCover, useVideoPreview } from "./VideoPreview";
import styles from "./FeaturedVideos.module.css";

const occasions = ["all", "wedding", "engagement", "celebrations"] as const;
type Occasion = (typeof occasions)[number];

function move(rail: HTMLUListElement, delta: number) {
  const first = rail.children[0] as HTMLElement;
  const second = rail.children[1] as HTMLElement;
  if (!second) return;
  const step = second.offsetLeft - first.offsetLeft;
  if (step <= 0) return;
  rail.scrollTo({
    left: (Math.round(rail.scrollLeft / step) + delta) * step,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

export function FeaturedVideos({
  videos,
  language,
}: {
  videos: FeaturedVideo[];
  language: SiteLanguage;
}) {
  const [selected, setOccasion] = useState<Occasion>("all");
  const [hovered, setHovered] = useState<string | null>(null);
  const { play, viewer } = useVideoPreview();
  const section = useRef<HTMLElement>(null);
  const rail = useRef<HTMLUListElement>(null);
  const indicator = useRef<() => void>(null);
  const drag = useRef<{ x: number; left: number; id: number } | null>(null);
  const [range, setRange] = useState({
    first: 1,
    last: 0,
    start: true,
    end: true,
  });
  const { featured: t, nav } = siteMessages(language);
  const counts = { all: 0, wedding: 0, engagement: 0, celebrations: 0 };
  for (const video of videos) counts[video.occasion] = video.total;
  counts.all = counts.wedding + counts.engagement + counts.celebrations;
  const occasion = counts[selected] ? selected : "all";
  const items = videos
    .filter((video) => occasion === "all" || video.occasion === occasion)
    .slice(0, 10);
  const heading =
    language === "en" ? "Featured Video Invites" : nav.videoInvites;
  const collectionLabel =
    language === "en"
      ? counts.all === 1
        ? "videos"
        : counts.all + " videos"
      : String(counts.all);

  useLayoutEffect(() => {
    const scope = new BrowserScope(section.current!, () => {});
    indicator.current = initializeTabIndicator(scope, {
      container: ".fs-tabs",
      tab: "button",
      active: 'button[aria-pressed="true"]',
      className: "fs-tab-indicator",
      group: "video-tabs",
    });
    return () => scope.dispose();
  }, []);
  useLayoutEffect(() => {
    indicator.current?.();
    const list = rail.current!;
    list.scrollLeft = 0;
    let frame = 0;
    function measure() {
      frame = 0;
      const left = list.scrollLeft,
        right = left + list.clientWidth;
      const slides = Array.from(list.children) as HTMLElement[];
      if (!slides.length) return;
      const origin = slides[0].offsetLeft;
      const first =
        slides.findIndex(
          (slide) => slide.offsetLeft - origin + slide.offsetWidth > left + 4,
        ) + 1;
      const last = slides.filter(
        (slide) => slide.offsetLeft - origin < right - 4,
      ).length;
      const start = left <= 2,
        end = right >= list.scrollWidth - 2;
      setRange((old) =>
        old.first === first &&
        old.last === last &&
        old.start === start &&
        old.end === end
          ? old
          : { first, last, start, end },
      );
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(measure);
    }
    measure();
    const resize = new ResizeObserver(schedule);
    resize.observe(list);
    list.addEventListener("scroll", schedule, { passive: true });
    return () => {
      resize.disconnect();
      list.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, [occasion, videos]);

  return (
    <section
      className={"vz-section fs-section fs-previews " + styles.section}
      id="featured-videos"
      ref={section}
      aria-labelledby="featured-video-title"
      lang={language}
    >
      <div className="fs-layout">
        <div className="fs-header">
          <div className="fs-heading">
            <h2 id="featured-video-title">{heading}</h2>
            <p>
              {language === "en"
                ? "Find a film that feels like you."
                : t.subtitle}
            </p>
          </div>
          <Link
            className="fs-see-all"
            href="/video-invitations/"
            prefetch={false}
          >
            <span>
              {t.seeAll}
              <span className="fs-see-all-more">
                {t.seeAllCount(collectionLabel)}
              </span>
            </span>
            <svg aria-hidden="true">
              <use href="#i-arrow" />
            </svg>
          </Link>
        </div>
        <div className="fs-toolbar">
          <div className="fs-tabs" role="group" aria-label={heading}>
            {occasions.map((key) => (
              <button
                key={key}
                type="button"
                aria-controls="featured-video-rail"
                aria-pressed={key === occasion}
                disabled={!counts[key]}
                onClick={() => setOccasion(key)}
              >
                {t.tabs[key]} <span className="fs-count">{counts[key]}</span>
              </button>
            ))}
          </div>
          <div className="fs-nav" role="group" aria-label={heading}>
            {[-1, 1].map((direction) => (
              <button
                type="button"
                key={direction}
                className={
                  "fs-arrow " + (direction < 0 ? "fs-prev" : "fs-next")
                }
                disabled={direction < 0 ? range.start : range.end}
                aria-label={direction < 0 ? "Previous video" : "Next video"}
                aria-controls="featured-video-rail"
                onClick={() => move(rail.current!, direction)}
              >
                <svg aria-hidden="true">
                  <use href="#i-arrow" />
                </svg>
              </button>
            ))}
          </div>
        </div>
        <div className="fs-stage">
          <ul
            className="fs-rail"
            id="featured-video-rail"
            ref={rail}
            tabIndex={0}
            role="list"
            aria-roledescription="carousel"
            aria-label={heading}
            onKeyDown={(event) => {
              const delta = {
                ArrowLeft: -1,
                ArrowRight: 1,
                Home: -items.length,
                End: items.length + 1,
              }[event.key];
              if (delta) {
                event.preventDefault();
                move(event.currentTarget, delta);
              }
            }}
            onPointerDown={(event) => {
              if (event.pointerType === "mouse" && event.button === 0)
                drag.current = {
                  x: event.clientX,
                  left: event.currentTarget.scrollLeft,
                  id: event.pointerId,
                };
            }}
            onPointerMove={(event) => {
              const start = drag.current,
                list = event.currentTarget;
              if (!start || start.id !== event.pointerId) return;
              const distance = start.x - event.clientX;
              if (!list.hasPointerCapture(start.id)) {
                if (Math.abs(distance) < 6) return;
                list.setPointerCapture(start.id);
                setHovered(null);
                list.classList.add("is-dragging");
              }
              list.scrollLeft = start.left + distance;
            }}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerLeave={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId))
                drag.current = null;
            }}
            onLostPointerCapture={(event) => {
              drag.current = null;
              event.currentTarget.classList.remove("is-dragging");
            }}
          >
            {items.map((item) => (
              <li className="fs-slide" key={item.id}>
                <button
                  type="button"
                  className="fs-card"
                  aria-label={"Preview and personalise " + item.title}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse" && !event.buttons)
                      setHovered(item.id);
                  }}
                  onPointerLeave={() => setHovered(null)}
                  onClick={() => {
                    setHovered(null);
                    play(item);
                  }}
                >
                  <span className="fs-artwork">
                    <span className={styles.film}>
                      <VideoCover item={item} hovered={hovered === item.id} />
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {videos.length >= 3 && (
              <li className="fs-slide fs-slide-end">
                <Link
                  className="fs-card fs-card-end"
                  href="/video-invitations/"
                  prefetch={false}
                >
                  <span className="fs-end-stack" aria-hidden="true">
                    {videos.slice(0, 3).map((video) => (
                      <img
                        key={video.id}
                        loading="lazy"
                        alt=""
                        src={
                          "/video-invitations/" + video.id + "/preview/?cover=1"
                        }
                      />
                    ))}
                  </span>
                  <strong>
                    {language === "en" ? collectionLabel : nav.videoInvites}
                  </strong>
                  <span>{t.endHint}</span>
                  <span className="fs-end-cta">
                    {t.explore}
                    <svg aria-hidden="true">
                      <use href="#i-arrow" />
                    </svg>
                  </span>
                </Link>
              </li>
            )}
          </ul>
        </div>
        <div className="fs-footer">
          <span className="fs-position" aria-live="polite">
            {range.first > items.length
              ? t.fullCollection
              : language === "en" && items.length === 1
                ? "1 featured video"
                : range.last > 0 &&
                  t.position(
                    range.first,
                    Math.min(range.last, items.length),
                    items.length,
                  )}
          </span>
          <span>{t.madeToBeYours}</span>
        </div>
      </div>
      {viewer}
    </section>
  );
}
