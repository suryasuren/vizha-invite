// Sampled backdrop colours. Key only near-matching pixels so the page shows
// through the artwork without fading the edges of the invitation itself.
const backdrops = {
  peach: "#fdd8cc",
  coral: "#fdcfc3",
  blush: "#fcd5c7",
};

export function BackdropFilters() {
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
