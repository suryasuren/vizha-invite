"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="container" style={{ paddingBlock: "5rem" }}>
      <h1>We couldn’t open this page</h1>
      <p>Your saved designs remain in this browser.</p>
      <button type="button" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
