export type AdminIconName =
  | "arrow"
  | "refresh"
  | "check"
  | "file"
  | "lock"
  | "close"
  | "store"
  | "logout"
  | "chevron"
  | "plus"
  | "orders"
  | "grid"
  | "video"
  | "globe"
  | "external"
  | "search";

export function AdminIcon({ name }: { name: AdminIconName }) {
  const paths = {
    store:
      "M3 8v9h14V8M2 7l2-4h12l2 4a2.67 2.67 0 0 1-5.33 0 2.67 2.67 0 0 1-5.34 0A2.67 2.67 0 0 1 2 7ZM8 17v-5h4v5",
    logout: "M9 3H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h5M8 10h10m-4-4 4 4-4 4",
    chevron: "m5 8 5 5 5-5",
    plus: "M3 10h14M10 3v14",
    orders: "M4 2.5h12v15l-3-2-3 2-3-2-3 2zM7 6h6M7 9h6M7 12h3",
    grid: "M3 3h5v6H3zM12 3h5v4h-5zM3 13h5v4H3zM12 11h5v6h-5z",
    video:
      "M4 3h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 7l5 3-5 3z",
    globe:
      "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM2 10h16M10 2c-4.5 4-4.5 12 0 16 4.5-4 4.5-12 0-16Z",
    external: "M5 15 15 5M6 5h9v9",
    search: "M15 9a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-1.5 4.5L18 18",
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
