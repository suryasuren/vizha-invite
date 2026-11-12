import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <link rel="stylesheet" href="/assets/fonts.css" />
      <link rel="stylesheet" href="/styles.css" />
      <main className="container" style={{ paddingBlock: "5rem" }}>
        <h1>Page not found</h1>
        <p>
          This page may have moved. Your saved invitations are still in this
          browser.
        </p>
        <Link href="/e-invitations.html">Explore invitations</Link>
      </main>
    </>
  );
}
