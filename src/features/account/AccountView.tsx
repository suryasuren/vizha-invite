import { IconLibrary } from "@/components/site/IconLibrary";
import { MenuDialog } from "@/components/site/MenuDialog";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import Link from "next/link";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { checkoutStates } from "@/features/cart/checkout-options.js";

const symbols: Record<string, React.ReactNode> = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7" />
      <path d="m16 16 5 5" />
    </>
  ),
  copy: (
    <>
      <rect x="7" y="7" width="13" height="14" rx="2" />
      <path d="M16 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h2" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4" />
    </>
  ),
  arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
  heart: (
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z" />
  ),
  chevron: <path d="m9 5 7 7-7 7" />,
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
    <>
      <IconLibrary />
      <a className="skip-link" href="#main">
        Skip to account content
      </a>
      <SiteHeader active="/account/" />
      <main id="main" className="account-page">
        <svg className="symbols" aria-hidden="true">
          <defs>
            {Object.entries(symbols).map(([name, paths]) => (
              <symbol key={name} id={`account-${name}`} viewBox="0 0 24 24">
                {paths}
              </symbol>
            ))}
          </defs>
        </svg>
        <div className="account-layout">
          <header className="dashboard-heading">
            <p id="page-eyebrow">Your profile</p>
            <a
              className="dashboard-link"
              data-view="profile"
              href="#profile"
              hidden
            >
              <Icon name="arrow" /> Back to profile
            </a>
            <h1 id="page-title" tabIndex={-1}>
              <span id="dashboard-greeting">
                Welcome back,{" "}
                <strong data-first-name>
                  {profile.name.trim().split(/\s+/)[0]}
                </strong>
              </span>
              <span id="account-section-title" hidden />
            </h1>
          </header>
          <section
            data-panel="profile"
            id="panel-profile"
            aria-labelledby="page-title"
          >
            <section
              className="dashboard-card dashboard-personal"
              aria-labelledby="personal-heading"
            >
              <div className="dashboard-card-heading">
                <h2 id="personal-heading">Personal details</h2>
                <button
                  className="dashboard-link"
                  type="button"
                  id="profile-edit"
                  aria-haspopup="dialog"
                  aria-controls="profile-dialog"
                >
                  <svg aria-hidden="true">
                    <use href="#i-edit" />
                  </svg>{" "}
                  Edit
                </button>
              </div>
              <dl>
                <div>
                  <dt>Full name</dt>
                  <dd data-profile-name>{profile.name}</dd>
                </div>
                <div>
                  <dt>Mobile number</dt>
                  <dd data-profile-mobile>
                    {profile.mobile.replace(/^(\+91)(\d{10})$/, "$1 $2")}
                  </dd>
                </div>
                <div>
                  <dt>Email address</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt>Delivery address</dt>
                  <dd data-profile-state>{profile.state}</dd>
                </div>
              </dl>
            </section>
            <section
              className="dashboard-card dashboard-recent"
              aria-labelledby="recent-heading"
            >
              <div className="dashboard-card-heading">
                <h2 id="recent-heading">Recent order</h2>
                <a className="dashboard-link" data-view="orders" href="#orders">
                  All orders <Icon name="arrow" />
                </a>
              </div>
              <div id="recent-order" aria-live="polite" aria-busy="true">
                <div className="recent-row" aria-hidden="true">
                  <span className="recent-thumbnail vz-skeleton-block" />
                  <div className="recent-info">
                    <span className="vz-skeleton-block" />
                    <span className="vz-skeleton-block" />
                  </div>
                  <div className="recent-actions">
                    <span className="vz-skeleton-block" />
                    <span className="vz-skeleton-block" />
                  </div>
                </div>
              </div>
            </section>
            <a
              className="dashboard-card dashboard-favourites"
              href="#saved"
              data-view="saved"
            >
              <img
                src="/assets/favourites-envelope.webp"
                alt=""
                width="576"
                height="576"
              />
              <span>Favourites</span>
              <Icon name="chevron" />
            </a>
          </section>
          <dialog id="profile-dialog" aria-labelledby="edit-heading">
            <div className="profile-dialog-heading">
              <h2 id="edit-heading">Edit personal details</h2>
              <button
                type="button"
                id="profile-close"
                aria-label="Close editor"
              >
                <Icon name="close" />
              </button>
            </div>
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
          </dialog>
          <section
            data-panel="orders"
            id="panel-orders"
            aria-labelledby="page-title"
            hidden
          >
            <div className="order-tools">
              <div
                className="order-filters"
                role="group"
                aria-label="Filter by order status"
              >
                {Object.entries({
                  all: "All orders",
                  paid: "Paid",
                  failed: "Failed",
                  cancelled: "Cancelled",
                }).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    data-order-filter={value}
                    aria-pressed={value === "all"}
                    aria-controls="account-orders"
                    disabled
                  >
                    {label} <span>(…)</span>
                  </button>
                ))}
              </div>
              <label className="order-search">
                <Icon name="search" />
                <input
                  id="order-search"
                  type="search"
                  placeholder="Search by order ID or design name"
                  aria-label="Search by order ID or design name"
                  aria-controls="account-orders"
                  autoComplete="off"
                  maxLength={100}
                  disabled
                />
              </label>
            </div>
            <div id="account-orders" aria-live="polite" aria-busy="true">
              <LoadingSkeleton kind="orders" />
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
                ? "No real money is charged for test orders."
                : "Your payment details and invoices, securely kept together."}
            </p>
          </section>
          <section
            data-panel="saved"
            id="panel-saved"
            className="dashboard-card"
            aria-labelledby="page-title"
            hidden
          >
            <div className="shortlist-empty" hidden>
              <img
                src="/assets/favourites-envelope.webp"
                alt=""
                width="576"
                height="576"
              />
              <div>
                <h2>No favourites yet</h2>
                <p>
                  Tap the heart on an invitation to save it here in this
                  browser.
                </p>
              </div>
              <Link className="saved-primary" href="/e-invitations/">
                Explore invitations <Icon name="arrow" />
              </Link>
            </div>
            <div id="saved-collection">
              <div className="dashboard-card-heading">
                <h2 id="saved-summary">Favourites</h2>
                <Link className="dashboard-link" href="/e-invitations/">
                  Explore invitations <Icon name="arrow" />
                </Link>
              </div>
              <div id="saved-designs" aria-live="polite">
                <LoadingSkeleton kind="saved" />
              </div>
              <p className="account-footnote">
                <Icon name="heart" /> Your favourites are saved in this browser.
              </p>
            </div>
          </section>
        </div>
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
      </main>
      <SiteFooter account />
      <MenuDialog active="/account/" />
    </>
  );
}
