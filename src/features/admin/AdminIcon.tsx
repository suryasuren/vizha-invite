export type AdminIconName =
  "arrow" | "refresh" | "check" | "file" | "lock" | "close";

export function AdminIcon({ name }: { name: AdminIconName }) {
  const paths = {
    arrow: "M5 10h10m-4-4 4 4-4 4",
    refresh: "M16 8a6 6 0 1 0 0 5M16 3v5h-5",
    check: "m4 10 4 4 8-8",
    file: "M11 2H4v16h12V7l-5-5Zm0 0v5h5M7 11h6M7 14h4",
    lock: "M6 9V6a4 4 0 0 1 8 0v3M4 9h12v9H4zM10 12v3",
    close: "m5 5 10 10M15 5 5 15",
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
