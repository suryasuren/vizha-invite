import Link from "next/link";
export function Announcement() {
  return (
    <>
      <div className="announcement vz-announcement">
        <p>
          {
            "Every design previews in Tamil, Telugu, Kannada, Malayalam, Hindi and English "
          }
          <Link href="/e-invitations.html">
            Browse designs <span aria-hidden="true">→</span>
          </Link>
        </p>
      </div>
    </>
  );
}
