import Link from "next/link";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { checkoutStates } from "@/features/cart/checkout-options.js";

const symbols: Record<string, React.ReactNode> = {
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  heart: (
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
    </>
  ),
  bag: (
    <>
      <path d="M5 7h14l2 14H3ZM8 8V6a4 4 0 0 1 8 0v2" />
    </>
  ),
  receipt: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 7h6M9 11h6M9 15h3" />
    </>
  ),
  camera: (
    <>
      <path d="M8 6l2-3h4l2 3h4v14H4V6Z" />
      <circle cx="12" cy="12" r="4" />
    </>
  ),
  close: <path d="m6 6 12 12M6 18 18 6" />,
  check: <path d="m5 12 4 4L19 6" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
    </>
  ),
  logout: (
    <>
      <path d="M10 4H4v16h6M10 12h11m-4-4 4 4-4 4" />
    </>
  ),
};
function Icon({ name }: { name: string }) {
  return (
    <svg aria-hidden="true">
      <use href={`#account-${name}`} />
    </svg>
  );
}

export function AccountView({
  user,
  profile,
  environment,
}: {
  user: { name: string; email: string; image?: string | null };
  profile: {
    name: string;
    mobile: string;
    state: string;
    whatsapp_mobile: string;
  };
  environment: string;
}) {
  const initials = profile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  const photo = user.image?.startsWith("data:image/jpeg;base64,")
    ? user.image
    : "";
  return (
    <div className="account-page">
      <a className="skip-link" href="#page-title">
        Skip to account content
      </a>
      <svg className="symbols" aria-hidden="true">
        <defs>
          {Object.entries(symbols).map(([name, paths]) => (
            <symbol key={name} id={`account-${name}`} viewBox="0 0 24 24">
              {paths}
            </symbol>
          ))}
        </defs>
      </svg>
      <header className="account-header">
        <Link
          className="account-brand"
          href="/"
          aria-label="Vizha Invites home"
        >
          <img
            src="/assets/vizha-p7-emblem.png"
            alt=""
            width={32}
            height={36}
          />
          <span>
            Vizha <strong>Invites</strong>
          </span>
        </Link>
        <nav className="account-header-links" aria-label="Main navigation">
          <Link href="/e-invitations/">Explore invitations</Link>
          <Link href="/cart/" aria-label="Your shopping bag">
            <Icon name="bag" />
            <span>Your bag</span>
          </Link>
        </nav>
        <span className="account-header-current">
          <Icon name="user" /> My account
        </span>
      </header>
      <div className="account-hero">
        <div className="account-hero-inner">
          <p className="account-breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span> My account
          </p>
          <h1>Your celebration space.</h1>
          <p>
            A little home for your details, invitations and happy occasions.
          </p>
          <img
            src="/assets/catalogue-lotus.png"
            alt=""
            width={320}
            height={213}
          />
        </div>
      </div>
      <div className="account-layout">
        <aside className="account-sidebar" aria-label="Account navigation">
          <div className="account-identity">
            <div className="account-avatar" data-avatar>
              <span data-avatar-initials>{initials}</span>
              <img
                data-avatar-image
                src={photo || undefined}
                alt="Your profile"
                hidden={!photo}
                width={80}
                height={80}
              />
            </div>
            <h2 data-profile-name>{profile.name}</h2>
            <p className="account-identity-email">{user.email}</p>
            <span className="account-verified">
              <Icon name="check" /> Email verified
            </span>
          </div>
          <nav className="account-tabs" aria-label="Your account">
            <a href="#profile" data-view="profile" aria-current="page">
              <Icon name="user" />
              <span>Profile</span>
              <Icon name="arrow" />
            </a>
            <a href="#orders" data-view="orders">
              <Icon name="receipt" />
              <span>Order history</span>
              <Icon name="arrow" />
            </a>
            <a href="#saved" data-view="saved">
              <Icon name="heart" />
              <span>Saved designs</span>
              <span className="saved-badge" data-saved-count>
                0
              </span>
            </a>
          </nav>
          <div className="account-sidebar-bottom">
            <Link href="/help/">A little help?</Link>
            <button type="button" data-account-logout>
              <Icon name="logout" /> Sign out
            </button>
          </div>
        </aside>
        <main id="main" className="account-main">
          <header className="page-heading">
            <div>
              <h2 id="page-title" tabIndex={-1}>
                Your profile
              </h2>
              <p id="page-eyebrow">The details that make this space yours.</p>
            </div>
            <span className="account-private">
              <Icon name="lock" /> Just for you
            </span>
          </header>
          <section
            data-panel="profile"
            id="panel-profile"
            aria-labelledby="page-title"
          >
            <form id="account-profile-form" className="profile-card">
              <div className="profile-photo-row">
                <div
                  className="account-avatar account-avatar-large"
                  data-avatar
                >
                  <span data-avatar-initials>{initials}</span>
                  <img
                    data-avatar-image
                    src={photo || undefined}
                    alt="Your profile"
                    hidden={!photo}
                    width={88}
                    height={88}
                  />
                </div>
                <div className="profile-photo-copy">
                  <h3>A familiar face</h3>
                  <p>Add a photo to make your profile feel like you.</p>
                  <div className="profile-photo-actions">
                    <button
                      className="photo-button"
                      type="button"
                      id="profile-photo-choose"
                    >
                      <Icon name="camera" /> Change photo
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      id="profile-photo-remove"
                      hidden={!photo}
                    >
                      Remove
                    </button>
                  </div>
                  <p className="field-hint">JPG, PNG or WebP · up to 5 MB</p>
                </div>
                <input
                  id="profile-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  aria-label="Choose profile photo"
                />
              </div>
              <div className="profile-fields">
                <label>
                  Full name
                  <input
                    name="name"
                    id="profile-name"
                    autoComplete="name"
                    defaultValue={profile.name}
                    required
                    minLength={2}
                    maxLength={100}
                  />
                </label>
                <label>
                  Email address
                  <span className="profile-email-field">
                    <input
                      name="email"
                      type="email"
                      autoComplete="email"
                      value={user.email}
                      readOnly
                      aria-describedby="profile-email-help"
                    />
                    <Icon name="lock" />
                  </span>
                  <span className="field-hint" id="profile-email-help">
                    Your verified sign-in email.
                  </span>
                </label>
                <label>
                  Mobile number
                  <input
                    name="mobile"
                    id="profile-mobile"
                    type="tel"
                    autoComplete="tel"
                    defaultValue={profile.mobile}
                    required
                    maxLength={20}
                  />
                </label>
                <label>
                  WhatsApp number
                  <input
                    name="whatsappMobile"
                    id="profile-whatsapp"
                    type="tel"
                    defaultValue={profile.whatsapp_mobile}
                    required
                    maxLength={20}
                  />
                </label>
                <label className="profile-state">
                  State / union territory
                  <select
                    name="state"
                    id="profile-state"
                    autoComplete="address-level1"
                    defaultValue={profile.state}
                    required
                  >
                    {checkoutStates.map((state) => (
                      <option key={state} value={state}>
                        {state}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="profile-save-row">
                <p id="profile-status" role="status" aria-live="polite">
                  Your details are kept with your account.
                </p>
                <button
                  type="submit"
                  className="button button-primary"
                  id="profile-save"
                >
                  Save changes <Icon name="check" />
                </button>
              </div>
            </form>
            <p className="account-footnote">
              <Icon name="lock" /> Signed in securely with email. No password to
              remember.
            </p>
          </section>
          <section
            data-panel="orders"
            id="panel-orders"
            aria-labelledby="page-title"
            hidden
          >
            <div id="account-orders" aria-live="polite">
              <LoadingSkeleton label="Loading your orders…" />
            </div>
            <button
              type="button"
              className="button button-outline"
              id="account-orders-more"
              hidden
            >
              Load more orders
            </button>
            <p className="account-footnote">
              <Icon name="lock" />
              {environment === "staging"
                ? "Test orders are marked clearly. No real money is charged."
                : "Your payment details and invoices, securely kept together."}
            </p>
          </section>
          <section
            data-panel="saved"
            id="panel-saved"
            aria-labelledby="page-title"
            hidden
          >
            <div className="saved-toolbar">
              <span id="saved-summary">Your shortlist</span>
              <Link href="/e-invitations/">
                Find another favourite <Icon name="arrow" />
              </Link>
            </div>
            <div id="saved-designs" className="saved-grid" aria-live="polite">
              <LoadingSkeleton label="Loading your saved designs…" />
            </div>
            <p className="account-footnote">
              <Icon name="heart" /> Your shortlist is saved in this browser.
            </p>
          </section>
        </main>
      </div>
      <footer className="account-footer">
        <Link className="account-brand" href="/">
          Vizha <strong>Invites</strong>
        </Link>
        <p>Made for your beautiful beginnings.</p>
        <nav aria-label="Account footer">
          <Link href="/help/">Help</Link>
          <Link href="/privacy/">Privacy</Link>
          <Link href="/terms/">Terms</Link>
        </nav>
      </footer>
      <div className="undo-toast" id="undo-toast" hidden>
        <span id="undo-message" role="status" />
        <button id="undo-remove" type="button">
          Undo
        </button>
        <button
          id="dismiss-undo"
          type="button"
          aria-label="Dismiss notification"
        >
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}
