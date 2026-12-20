"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useRef, useState } from "react";

import {
  heroSlideCookie,
  slides,
  heroSizes,
  heroSourceSet,
} from "./hero-slides";

const artworkWidth = 1536;
const artworkHeight = 1024;
const heroScale = 1.04;

// Sampled backdrop colours. Key only near-matching pixels so the page shows
// through the artwork without fading the edges of the invitation itself.
const backdrops = {
  peach: "#fdd8cc",
  coral: "#fdcfc3",
  blush: "#fcd5c7",
};

function BackdropFilters() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{ position: "absolute" }}
    >
      <defs>
        {Object.entries(backdrops).map(([name, color]) => (
          <filter
            key={name}
            id={`hero-${name}`}
            colorInterpolationFilters="sRGB"
          >
            <feFlood floodColor={color} />
            <feBlend in2="SourceGraphic" mode="difference" />
            {/* Ramp opacity from zero to one over 8–24 levels of RGB difference. */}
            <feColorMatrix
              result="matte"
              values="0 0 0 0 0
                      0 0 0 0 0
                      0 0 0 0 0
                      16 16 16 0 -0.5"
            />
            <feComposite in="SourceGraphic" operator="in" in2="matte" />
          </filter>
        ))}
      </defs>
    </svg>
  );
}

function HeroHeadline({ active, fading }: { active: number; fading: boolean }) {
  return (
    <>
      <p className="vh-invite-eyebrow">Digital invitations &amp; more</p>
      <h1
        id="hero-title"
        aria-label="Beautiful invitations for every celebration."
      >
        Beautiful invitations
        <span className="vh-invite-phrases" aria-hidden="true">
          {slides.map(([id, , , , phrase], index) => (
            <em
              key={id}
              className={index === active && !fading ? "is-visible" : ""}
            >
              {phrase}
            </em>
          ))}
        </span>
      </h1>
    </>
  );
}

export function HeroSlideshow({
  children,
  initialSlide,
}: {
  children: ReactNode;
  initialSlide: number;
}) {
  const artwork = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState<number>(initialSlide);
  const [requested, setRequested] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<Record<number, boolean>>({});
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(false);
  const [prefetch, setPrefetch] = useState<number | null>(null);
  const next = slides.findIndex(
    (_, offset) =>
      offset > 0 && loaded[(active + offset) % slides.length] !== false,
  );
  const upcoming = next < 0 ? active : (active + next) % slides.length;
  const target = requested ?? upcoming;
  const switching = requested !== null || loaded[active] === false;
  const playing = visible && !paused && !reduced;
  const fading = playing && requested !== null && loaded[target];

  // Advance once per visit, never on autoplay or a prefetched request.
  useEffect(() => {
    const [nextId] = slides[(initialSlide + 1) % slides.length];
    document.cookie = `${heroSlideCookie}=${nextId}; Path=/; SameSite=Lax`;
  }, [initialSlide]);

  useEffect(() => {
    // Zoom and moving between displays can change the pixel ratio without a resize.
    let density: MediaQueryList;
    function updateDensity() {
      const ratio = window.devicePixelRatio || 1;
      artwork.current?.style.setProperty(
        "--native-width",
        `${artworkWidth / ratio}px`,
      );
      density = window.matchMedia(`(resolution: ${ratio}dppx)`);
      density.addEventListener("change", updateDensity, { once: true });
    }
    updateDensity();
    return () => density.removeEventListener("change", updateDensity);
  }, []);

  useEffect(() => {
    const { connection } = navigator as Navigator & {
      connection?: EventTarget & { saveData?: boolean };
    };
    const respectDataSaver = () => {
      if (connection?.saveData) setPaused(true);
    };
    respectDataSaver();
    connection?.addEventListener("change", respectDataSaver);
    return () => connection?.removeEventListener("change", respectDataSaver);
  }, []);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(motion.matches);
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, []);

  const activeLoaded = loaded[active];
  useEffect(() => {
    let inView = false;
    const sync = () =>
      setVisible(
        inView && !document.hidden && document.readyState === "complete",
      );
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    if (artwork.current) observer.observe(artwork.current);
    window.addEventListener("load", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      window.removeEventListener("load", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  useEffect(() => {
    if (!activeLoaded || !playing || switching || upcoming === active) return;
    // Keep the next slide off the initial network queue and allow two seconds to decode.
    const warm = window.setTimeout(() => setPrefetch(upcoming), 3500);
    const timer = window.setTimeout(() => setRequested(upcoming), 5500);
    return () => {
      window.clearTimeout(warm);
      window.clearTimeout(timer);
    };
  }, [active, activeLoaded, playing, switching, upcoming]);

  useEffect(() => {
    if (!switching || !loaded[target] || (!playing && loaded[active] !== false))
      return;
    // Keep the current artwork visible until the replacement has decoded.
    const timer = window.setTimeout(
      () => {
        setActive(target);
        setRequested(null);
      },
      reduced || loaded[active] === false ? 0 : 500,
    );
    return () => window.clearTimeout(timer);
  }, [active, loaded, playing, reduced, switching, target]);

  return (
    <>
      <div
        className="vh-invite-visual"
        role="group"
        aria-label="Invitation slideshow"
      >
        <BackdropFilters />
        <button
          className="vh-invite-art"
          ref={artwork}
          type="button"
          disabled={reduced}
          aria-label={
            reduced
              ? slides[active][1]
              : paused
                ? "Resume invitation slideshow"
                : "Pause invitation slideshow"
          }
          onClick={() => setPaused((value) => !value)}
        >
          {slides.map(([slide, label, backdrop, scale], index) => {
            const current = index === active;
            const needed =
              index === target &&
              (switching || (playing && prefetch === target));
            if (!current && !needed && !loaded[index]) return null;
            return (
              <picture key={slide}>
                <source
                  type="image/avif"
                  sizes={heroSizes}
                  srcSet={heroSourceSet(slide)}
                />
                <Image
                  className={current && !fading ? "is-visible" : ""}
                  src={`/assets/hero-${slide}.webp`}
                  style={{
                    filter: `url(#hero-${backdrop})`,
                    scale: scale * heroScale,
                    maxWidth: `min(100%, calc(var(--native-width, 104%) / ${scale * heroScale}))`,
                  }}
                  width={artworkWidth}
                  height={artworkHeight}
                  unoptimized
                  alt={current ? label : ""}
                  loading="eager"
                  fetchPriority={current ? "high" : "low"}
                  onLoad={() =>
                    setLoaded((previous) => ({ ...previous, [index]: true }))
                  }
                  onError={() => {
                    setLoaded((previous) => ({ ...previous, [index]: false }));
                    setRequested(null);
                  }}
                />
              </picture>
            );
          })}
        </button>
      </div>
      <div className="vh-invite-scene">
        <div className="vh-invite-copy">
          <HeroHeadline active={active} fading={Boolean(fading)} />
          {children}
        </div>
      </div>
    </>
  );
}
