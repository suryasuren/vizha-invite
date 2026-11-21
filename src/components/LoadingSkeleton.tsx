export function LoadingSkeleton({
  label = "Loading…",
  kind = "list",
}: {
  label?: string;
  kind?: "list" | "card" | "cart" | "page" | "fields";
}) {
  if (kind === "fields")
    // Label + input bars, shaped like a form that is still loading.
    return (
      <div
        className="vz-skeleton vz-skeleton-fields"
        role="status"
        aria-label={label}
      >
        <span className="vz-sr-only">{label}</span>
        {Array.from({ length: 7 }, (_, index) => (
          <span key={index} aria-hidden="true">
            <i />
            <i />
          </span>
        ))}
      </div>
    );
  return (
    <div
      className={`vz-skeleton vz-skeleton-${kind}`}
      role="status"
      aria-label={label}
    >
      <span className="vz-sr-only">{label}</span>
      <div className="vz-skeleton-art" aria-hidden="true" />
      <div className="vz-skeleton-lines" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      {kind === "cart" && (
        <div className="vz-skeleton-summary" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
    </div>
  );
}
