"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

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

// Match the visible artwork height, accounting for the padding in each image.
const slides = [
  ["mandap", "Wedding mandap on a phone", "peach", 1],
  [
    "first-birthday",
    "Family celebrating a first birthday on a pop-up invitation",
    "coral",
    0.846,
  ],
  ["oonjal", "Couple on a flower-decorated oonjal", "coral", 0.91],
  ["housewarming", "Housewarming invitation", "peach", 0.87],
  ["peacock-fan", "Peacock invitation fan", "peach", 0.89],
  ["cradle", "Moonlit baby shower", "peach", 0.95],
  ["procession", "Wedding procession", "blush", 0.9],
  [
    "bharatanatyam",
    "Bharatanatyam dancer on a lotus invitation",
    "coral",
    0.86,
  ],
] as const;

export function HeroSlideshow() {
  const artwork = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(0);
  const [requested, setRequested] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<Record<number, boolean>>({});
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const next = slides.findIndex(
    (_, offset) =>
      offset > 0 && loaded[(active + offset) % slides.length] !== false,
  );
  const upcoming = next < 0 ? active : (active + next) % slides.length;
  const target = requested ?? upcoming;
  const switching = requested !== null || loaded[active] === false;
  const preloadNext = !paused && !reduced;
  const fading = requested !== null && loaded[target] && !reduced;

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
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(motion.matches);
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, []);

  const activeLoaded = loaded[active];
  useEffect(() => {
    if (!activeLoaded || !preloadNext || switching || upcoming === active)
      return;
    // Half a second to fade in, then eight seconds at full opacity.
    const timer = window.setTimeout(() => setRequested(upcoming), 8500);
    return () => window.clearTimeout(timer);
  }, [active, activeLoaded, preloadNext, switching, upcoming]);

  useEffect(() => {
    if (!switching || !loaded[target]) return;
    // Keep the current artwork visible until the replacement has decoded.
    const timer = window.setTimeout(
      () => {
        setActive(target);
        setRequested(null);
      },
      reduced || loaded[active] === false ? 0 : 500,
    );
    return () => window.clearTimeout(timer);
  }, [active, loaded, reduced, switching, target]);

  return (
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
          const needed = index === target && (switching || preloadNext);
          if (!current && !needed && !loaded[index]) return null;
          return (
            <Image
              key={slide}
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
          );
        })}
      </button>
    </div>
  );
}
