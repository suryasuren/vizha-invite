// Platform homepages requested for now; replace with business profiles when available.
const socialProfiles = [
  { id: "instagram", label: "Instagram", href: "https://www.instagram.com/" },
  { id: "facebook", label: "Facebook", href: "https://www.facebook.com/" },
  { id: "pinterest", label: "Pinterest", href: "https://www.pinterest.com/" },
  { id: "whatsapp", label: "WhatsApp", href: "https://www.whatsapp.com/" },
];

function SocialIcon({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {id === "instagram" && (
        <g fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle
            cx="17.3"
            cy="6.8"
            r="0.9"
            fill="currentColor"
            stroke="none"
          />
        </g>
      )}
      {id === "facebook" && (
        <path
          fill="currentColor"
          d="M14 21v-8h2.7l.4-3H14V8c0-.9.3-1.5 1.6-1.5h1.7V3.8c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2H8v3h2.6v8H14Z"
        />
      )}
      {id === "pinterest" && (
        <path
          fill="currentColor"
          d="M12 2a10 10 0 0 0-3.6 19.3c0-.8 0-1.8.2-2.7l1.3-5.4s-.3-.7-.3-1.7c0-1.6.9-2.8 2-2.8.9 0 1.3.7 1.3 1.5 0 .9-.6 2.4-.9 3.7-.3 1.1.6 2 1.7 2 2 0 3.5-2.1 3.5-5.2 0-2.7-1.9-4.5-4.6-4.5-3.1 0-4.9 2.3-4.9 4.7 0 .9.3 1.8.8 2.3l.2.6-.3 1c0 .2-.2.3-.5.2-1.3-.6-2.2-2.4-2.2-4.2 0-3.4 2.5-6.5 7.2-6.5 3.8 0 6.7 2.7 6.7 6.2 0 3.7-2.3 6.8-5.6 6.8-1.1 0-2.2-.6-2.6-1.3l-.7 2.7c-.2 1-.9 2-1.3 2.8A10 10 0 1 0 12 2Z"
        />
      )}
      {id === "whatsapp" && (
        <>
          <path
            d="M20.5 11.5a8.5 8.5 0 0 1-12.7 7.4L3 20.5l1.5-4.7a8.5 8.5 0 1 1 16-4.3Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            fill="currentColor"
            d="m8.1 7.2.7-.1c.2 0 .4.1.5.4l.8 1.8c.1.2.1.4-.1.6l-.6.7c-.2.2-.2.3-.1.5.5 1 1.4 1.9 2.5 2.5.2.1.4.1.6-.1l.8-1c.2-.2.4-.2.6-.1l1.8.9c.3.1.4.3.4.5 0 .7-.4 1.5-1 1.8-.7.3-1.6.3-2.7-.2-1.9-.8-3.6-2.4-4.6-4.3-.5-.9-.6-1.7-.3-2.5.2-.6.4-1 .7-1.4Z"
          />
        </>
      )}
    </svg>
  );
}

export function FooterSocials() {
  return (
    <div className="vz-footer-socials" role="group" aria-label="Social media">
      {socialProfiles.map(({ id, label, href }) => (
        <a
          key={id}
          className="vz-footer-social"
          data-social={id}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${label} (opens in a new tab)`}
          title={label}
        >
          <SocialIcon id={id} />
        </a>
      ))}
    </div>
  );
}
