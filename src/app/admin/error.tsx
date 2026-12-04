"use client";
export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <main className="admin-failure">
      <h1>Workspace unavailable</h1>
      <p>We couldn’t connect to the admin workspace. Please try again.</p>
      <button className="admin-primary" onClick={reset}>
        Try again
      </button>
      <a href="/admin/login/">Return to sign in</a>
    </main>
  );
}
