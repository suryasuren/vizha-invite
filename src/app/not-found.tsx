import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <main
        style={{
          padding: "5rem 24px",
          maxWidth: 1000,
          margin: "auto",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <h1>Page not found</h1>
        <p>
          This page may have moved. Your saved invitations are still in this
          browser.
        </p>
        <Link href="/e-invitations/">Explore invitations</Link>
      </main>
    </>
  );
}
