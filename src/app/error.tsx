"use client";
import { useEffect } from "react";
import { notify, dismissNotification } from "@/lib/notifications";

export default function ErrorPage({ reset }: { reset: () => void }) {
  useEffect(() => {
    notify(
      "We couldn’t open this page. Please try again.",
      "error",
      "page-error",
    );
    return () => dismissNotification("page-error");
  }, []);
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
