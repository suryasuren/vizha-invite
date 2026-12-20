// Keep the first painted artwork and the interactive canvas at the same scale.
export const compactStudioQuery =
  "(max-width: 800px), (max-width: 960px) and (max-height: 500px)";
export const compactStudio = () => matchMedia(compactStudioQuery).matches;

export function fitStudioPage(stage, doc) {
  const compact = compactStudio();
  return Math.max(
    compact ? 0.01 : 0.2,
    Math.min(
      (stage.clientWidth - (compact ? 24 : 64)) / doc.width,
      (stage.clientHeight - (compact ? 24 : 48)) / doc.height,
      1.2,
    ),
  );
}
