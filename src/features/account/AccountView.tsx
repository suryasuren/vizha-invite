import { LiveLink } from "@/components/LiveLink";
import Link from "next/link";

export function AccountView({
  user,
  profile,
  environment,
}: {
  user: { name: string; email: string };
  profile: {
    name: string;
    mobile: string;
    state: string;
    whatsapp_mobile: string;
  };
  environment: string;
}) {
  return (
    <>
      <a className="skip-link" href="#page-title">
        Skip to account content
      </a>
      <svg
        className="symbols"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <symbol id="lotus" viewBox="0 0 64 48">
          <path
            d={
              "M32 39C15 28 20 11 32 3c12 8 17 25 0 36ZM32 39C12 41 3 27 5 14c16 1 24 9 27 25Zm0 0c20 2 29-12 27-25-16 1-24 9-27 25ZM11 42h42"
            }
          ></path>
        </symbol>

        <symbol id="arrow" viewBox="0 0 24 24">
          <path d="M4 12h16m-6-6 6 6-6 6"></path>
        </symbol>

        <symbol id="heart" viewBox="0 0 24 24">
          <path
            d={
              "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"
            }
          ></path>
        </symbol>

        <symbol id="home" viewBox="0 0 24 24">
          <path d="m3 10 9-7 9 7v10H3Zm6 10v-7h6v7"></path>
        </symbol>

        <symbol id="invite" viewBox="0 0 24 24">
          <rect x="5" y="3" width={14} height={18} rx="2"></rect>
          <path d="M9 8h6M9 12h6M9 16h3"></path>
        </symbol>

        <symbol id="bag" viewBox="0 0 24 24">
          <path d="M5 7h14l2 14H3ZM8 8V6a4 4 0 0 1 8 0v2"></path>
        </symbol>

        <symbol id="user" viewBox="0 0 24 24">
          <circle cx="12" cy="7" r="4"></circle>
          <path d="M4 21v-2a8 8 0 0 1 16 0v2"></path>
        </symbol>

        <symbol id="close" viewBox="0 0 24 24">
          <path d="m6 6 12 12M6 18 18 6"></path>
        </symbol>

        <symbol id="globe" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9"></circle>
          <ellipse cx="12" cy="12" rx="4" ry="9"></ellipse>
          <path d="M3 12h18"></path>
        </symbol>
      </svg>
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" href="/" aria-label="Vizha Invites home">
            <span className="brand-mark">
              <img src="/assets/vizha-mark.svg" alt="" width={64} height={64} />
            </span>
            <span>
              Vizha <strong>Invites</strong>
              <small>Your celebration. Beautifully invited.</small>
            </span>
          </Link>
          <div className="header-actions">
            <Link href="/#collection" className="browse-link">
              Browse invitations{" "}
              <svg aria-hidden="true">
                <use href="#arrow"></use>
              </svg>
            </Link>
            <button className="exit-link" type="button" data-account-logout>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <div className="preview-banner">
        <span>
          {environment === "staging" ? "STAGING ACCOUNT" : "YOUR ACCOUNT"}
        </span>
        <p>
          {
            "Your profile and purchase history are connected to your account. Your design shortlist remains saved in this browser."
          }
        </p>
      </div>
      <div className="account-layout">
        <aside className="account-sidebar" aria-label="Account navigation">
          <div className="account-identity">
            <span className="identity-icon">
              <svg aria-hidden="true">
                <use href="#lotus"></use>
              </svg>
            </span>
            <div>
              <strong>{profile.name}</strong>
              <small>{user.email}</small>
            </div>
          </div>
          <nav aria-label="Your account">
            <a href="#overview" data-view="overview" aria-current="page">
              <svg aria-hidden="true">
                <use href="#home"></use>
              </svg>
              Overview
            </a>
            <a href="#saved" data-view="saved">
              <svg aria-hidden="true">
                <use href="#heart"></use>
              </svg>
              Saved designs{" "}
              <span className="saved-badge" data-saved-count="">
                0
              </span>
            </a>
            <a href="#invitations" data-view="invitations">
              <svg aria-hidden="true">
                <use href="#invite"></use>
              </svg>
              My invitations
            </a>
            <a href="#orders" data-view="orders">
              <svg aria-hidden="true">
                <use href="#bag"></use>
              </svg>
              Orders &amp; proofs
            </a>
            <a href="#settings" data-view="settings">
              <svg aria-hidden="true">
                <use href="#user"></use>
              </svg>
              Account &amp; preferences
            </a>
          </nav>
          <div className="sidebar-help">
            <span>CELEBRATING SOMETHING?</span>
            <p>
              Start with your occasion.
              <br />
              Find a design that feels like you.
            </p>
            <Link href="/#invite-finder">
              Find my invitation{" "}
              <svg aria-hidden="true">
                <use href="#arrow"></use>
              </svg>
            </Link>
          </div>
          <Link className="login-link" href="/login/">
            Manage your sign-in{" "}
            <svg aria-hidden="true">
              <use href="#arrow"></use>
            </svg>
          </Link>
        </aside>

        <main className="account-main">
          <div className="page-heading">
            <div>
              <span className="eyebrow" id="page-eyebrow">
                YOUR PEOPLE. YOUR MOMENTS.
              </span>
              <h1 id="page-title" tabIndex={-1}>
                Your celebration, at a glance.
              </h1>
            </div>
            <span className="local-label">
              {environment === "staging"
                ? "Staging · Test purchases"
                : "Your account"}
            </span>
          </div>

          <section
            id="panel-overview"
            data-panel="overview"
            aria-label="Account overview"
          >
            <div className="welcome-card">
              <div>
                <span className="eyebrow">
                  MAKE ROOM FOR SOMETHING BEAUTIFUL
                </span>
                <h2>
                  A little space for
                  <br />
                  your <em>big moments.</em>
                </h2>
                <p>
                  Find your favourites. Choose together.
                  <br />
                  Let your celebration begin.
                </p>
                <Link className="button button-primary" href="/#collection">
                  Explore invitations{" "}
                  <svg aria-hidden="true">
                    <use href="#arrow"></use>
                  </svg>
                </Link>
              </div>
              <img
                src="/assets/vow-and-bloom/tamil-paper-keepsake.webp"
                alt={
                  "Tamil invitation artwork with jasmine and maroon stationery"
                }
                width={900}
                height={1125}
              />
            </div>

            <div className="overview-shortcuts">
              <a href="#saved">
                <svg aria-hidden="true">
                  <use href="#heart"></use>
                </svg>
                <div>
                  <span className="shortcut-value" data-saved-count="">
                    0
                  </span>
                  <strong>Saved designs</strong>
                  <small>Your shortlist, on this device</small>
                </div>
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </a>
              <a href="#invitations">
                <svg aria-hidden="true">
                  <use href="#invite"></use>
                </svg>
                <div>
                  <strong>My invitations</strong>
                  <small>Explore the invitation area</small>
                </div>
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </a>
              <a href="#orders">
                <svg aria-hidden="true">
                  <use href="#bag"></use>
                </svg>
                <div>
                  <strong>Orders &amp; proofs</strong>
                  <small>Explore the order area</small>
                </div>
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </a>
            </div>

            <div className="section-heading">
              <div>
                <h2>A few favourites, all together.</h2>
                <p>Saved here, ready to look at with your loved ones.</p>
              </div>
              <a href="#saved">
                View all{" "}
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </a>
            </div>
            <div id="recent-designs" className="saved-grid" aria-live="polite">
              <p className="notice">Loading your saved designs…</p>
            </div>

            <section className="format-section" aria-labelledby="format-title">
              <div className="section-heading">
                <div>
                  <h2 id="format-title">Your joy. Your way to share it.</h2>
                  <p>Five digital formats, one beautiful beginning.</p>
                </div>
              </div>
              <nav
                className="format-links"
                aria-label="Browse invitation services"
              >
                <Link href="/#digital">
                  <span>01</span>
                  E-invitation cards{" "}
                  <svg aria-hidden="true">
                    <use href="#arrow"></use>
                  </svg>
                </Link>
                <Link href="/#videos">
                  <span>02</span>
                  Video invites{" "}
                  <svg aria-hidden="true">
                    <use href="#arrow"></use>
                  </svg>
                </Link>
                <Link href="/#web-invites">
                  <span>03</span>
                  Web invites{" "}
                  <svg aria-hidden="true">
                    <use href="#arrow"></use>
                  </svg>
                </Link>
                <Link href="/#video-3d">
                  <span>04</span>
                  3D video invites{" "}
                  <svg aria-hidden="true">
                    <use href="#arrow"></use>
                  </svg>
                </Link>
                <Link href="/#walk-in">
                  <span>05</span>
                  3D walk-in invitations{" "}
                  <svg aria-hidden="true">
                    <use href="#arrow"></use>
                  </svg>
                </Link>
              </nav>
            </section>
          </section>

          <section
            id="panel-saved"
            data-panel="saved"
            aria-label="Saved invitation designs"
            hidden={true}
          >
            <p className="section-intro">
              {
                "The designs you love, ready for a second look. These are saved in this browser, not synced to an account."
              }
            </p>
            <div className="saved-toolbar">
              <span id="saved-summary">Your shortlist</span>
              <Link href="/#collection">
                Add more designs{" "}
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </Link>
            </div>
            <div
              id="saved-designs"
              className="saved-grid"
              aria-live="polite"
            ></div>
          </section>

          <section
            id="panel-invitations"
            data-panel="invitations"
            aria-label="Your invitations"
            hidden={true}
          >
            <p className="section-intro">
              A dedicated place for your celebration’s invitations.
            </p>
            <div className="empty-panel">
              <span className="empty-icon">
                <svg aria-hidden="true">
                  <use href="#invite"></use>
                </svg>
              </span>
              <span className="eyebrow">INVITATION AREA · PREVIEW</span>
              <h2>
                Your next chapter
                <br />
                starts with an invitation.
              </h2>
              <p>
                {
                  "Published invitations will appear here when delivery is available. Your saved cart and purchase history are available in their respective sections."
                }
              </p>
              <Link className="button button-primary" href="/#invite-finder">
                Find an invitation{" "}
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </Link>
              <a className="plain-link" href="#saved">
                Look at saved designs
              </a>
            </div>
            <div className="help-note">
              <strong>Already found something you love?</strong>
              <p>
                {
                  "Keep it in your saved designs while you explore your options. This preview doesn’t create or publish an invitation."
                }
              </p>
            </div>
          </section>

          <section
            id="panel-orders"
            data-panel="orders"
            aria-label="Orders and design proofs"
            hidden={true}
          >
            <p className="section-intro">
              A clear place to follow your order and review your invitation.
            </p>
            <div id="account-orders" aria-live="polite">
              <p>Loading your purchase history…</p>
            </div>
            <button
              type="button"
              className="button button-outline"
              id="account-orders-more"
              hidden
            >
              Load more orders
            </button>
            <div className="help-note">
              <strong>Digital invitations only, for now.</strong>
              <p>
                {
                  "Discover e-invitation cards, video invites, web invites, 3D video invites, and 3D walk-in invitations. Printed cards are planned for later."
                }
              </p>
            </div>
          </section>

          <section
            id="panel-settings"
            data-panel="settings"
            aria-label="Account and browser preferences"
            hidden={true}
          >
            <p className="section-intro">
              Your browsing preferences, with a clear view of what’s stored.
            </p>
            <div className="settings-card">
              <div className="settings-heading">
                <span className="settings-icon">
                  <svg aria-hidden="true">
                    <use href="#user"></use>
                  </svg>
                </span>
                <div>
                  <h2>Your account</h2>
                  <p>Your verified email identifies your account.</p>
                </div>
              </div>
              <dl className="account-details">
                <div>
                  <dt>Sign-in status</dt>
                  <dd>Signed in</dd>
                </div>
                <div>
                  <dt>Email address</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt>Full name</dt>
                  <dd>{profile.name}</dd>
                </div>
                <div>
                  <dt>Mobile</dt>
                  <dd>{profile.mobile}</dd>
                </div>
                <div>
                  <dt>State</dt>
                  <dd>{profile.state}</dd>
                </div>
                <div>
                  <dt>WhatsApp</dt>
                  <dd>{profile.whatsapp_mobile}</dd>
                </div>
              </dl>
              <Link className="button button-outline" href="/login/">
                Return to sign-in{" "}
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </Link>
            </div>
            <div className="settings-card">
              <div className="settings-heading">
                <span className="settings-icon">
                  <svg aria-hidden="true">
                    <use href="#globe"></use>
                  </svg>
                </span>
                <div>
                  <h2>Browse in your language</h2>
                  <p>
                    {
                      "A preference for this browser. You can change it anytime."
                    }
                  </p>
                </div>
              </div>
              <form id="preference-form">
                <label htmlFor="preferred-language">
                  Preferred invitation language
                </label>
                <select id="preferred-language" name="language">
                  <option value="all">All languages</option>
                  <option value="ta">Tamil</option>
                  <option value="te">Telugu</option>
                  <option value="kn">Kannada</option>
                  <option value="ml">Malayalam</option>
                  <option value="hi">Hindi</option>
                  <option value="en">English</option>
                </select>
                <div className="preference-actions">
                  <button type="submit" className="button button-primary">
                    Save preference
                  </button>
                  <LiveLink id="browse-preference" href="/#collection">
                    Browse matching designs{" "}
                    <svg aria-hidden="true">
                      <use href="#arrow"></use>
                    </svg>
                  </LiveLink>
                </div>
                <p id="preference-status" role="status"></p>
              </form>
            </div>
            <div className="help-note">
              <strong>Your shortlist stays on this device.</strong>
              <p>
                {
                  "Saved designs, language preferences and optional state suggestions use this browser’s storage. Your verified email, profile, saved cart and purchase history are stored on our server. Clearing browser data does not delete your account or orders. We do not store a sign-in password or card credentials."
                }
              </p>
            </div>
          </section>

          <footer className="account-footer">
            Rooted in tradition. <em>Made personal.</em>
            <Link href="/">
              Back to Vizha Invites{" "}
              <svg aria-hidden="true">
                <use href="#arrow"></use>
              </svg>
            </Link>
          </footer>
        </main>
      </div>
      <div className="undo-toast" id="undo-toast" hidden={true}>
        <span id="undo-message" role="status"></span>
        <button id="undo-remove" type="button">
          Undo
        </button>
        <button
          id="dismiss-undo"
          type="button"
          aria-label="Dismiss notification"
        >
          <svg aria-hidden="true">
            <use href="#close"></use>
          </svg>
        </button>
      </div>
    </>
  );
}
