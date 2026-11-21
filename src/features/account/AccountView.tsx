import { LoadingSkeleton } from "@/components/LoadingSkeleton";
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
    <div className="account-page">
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
          <Link href="/cart/">
            Your cart{" "}
            <svg aria-hidden="true">
              <use href="#bag" />
            </svg>
          </Link>
        </nav>
        <button className="account-signout" type="button" data-account-logout>
          Sign out
        </button>
      </header>
      <div className="account-layout">
        <main id="main" className="account-main">
          <header className="page-heading">
            <div>
              <h1 id="page-title" tabIndex={-1}>
                My account
              </h1>
              <p id="page-eyebrow">
                Your invitations, orders and personal details, together.
              </p>
            </div>
            <Link className="account-browse" href="/e-invitations/">
              Explore invitations{" "}
              <svg aria-hidden="true">
                <use href="#arrow" />
              </svg>
            </Link>
          </header>

          <nav className="account-tabs" aria-label="Your account">
            <a href="#overview" data-view="overview" aria-current="page">
              Overview
            </a>
            <a href="#saved" data-view="saved">
              Saved designs{" "}
              <span className="saved-badge" data-saved-count="">
                0
              </span>
            </a>
            <a href="#invitations" data-view="invitations">
              My invitations
            </a>
            <a href="#orders" data-view="orders">
              Order history
            </a>
            <a href="#settings" data-view="settings">
              Profile &amp; preferences
            </a>
          </nav>

          <section
            id="panel-overview"
            data-panel="overview"
            aria-label="Account overview"
          >
            <div className="welcome-card">
              <div>
                <p className="welcome-name">Welcome back, {profile.name}.</p>
                <h2>
                  Your celebrations,
                  <br />
                  all in one place.
                </h2>
                <p>Pick up where you left off. Make something worth sharing.</p>
                <Link className="button button-primary" href="/cart/">
                  View your cart{" "}
                  <svg aria-hidden="true">
                    <use href="#arrow" />
                  </svg>
                </Link>
              </div>
              <img
                src="/assets/catalogue-lotus.png"
                alt=""
                width={480}
                height={320}
              />
            </div>

            <div className="account-overview-grid">
              <section
                className="account-section"
                aria-labelledby="recent-orders-title"
              >
                <div className="section-heading">
                  <div>
                    <h2 id="recent-orders-title">Recent orders</h2>
                    <p>Your purchases and payment details.</p>
                  </div>
                  <a href="#orders">
                    View all{" "}
                    <svg aria-hidden="true">
                      <use href="#arrow" />
                    </svg>
                  </a>
                </div>
                <div id="account-recent-orders" aria-live="polite">
                  <LoadingSkeleton label="Loading your orders…" />
                </div>
              </section>
              <section
                className="account-profile-summary"
                aria-labelledby="profile-summary-title"
              >
                <div className="section-heading">
                  <h2 id="profile-summary-title">Your details</h2>
                  <a href="#settings">
                    View profile{" "}
                    <svg aria-hidden="true">
                      <use href="#arrow" />
                    </svg>
                  </a>
                </div>
                <dl>
                  <div>
                    <dt>Name</dt>
                    <dd>{profile.name}</dd>
                  </div>
                  <div>
                    <dt>Email address</dt>
                    <dd>{user.email}</dd>
                  </div>
                  <div>
                    <dt>Location</dt>
                    <dd>{profile.state}, India</dd>
                  </div>
                </dl>
                <p className="account-security-note">
                  <svg aria-hidden="true">
                    <use href="#user" />
                  </svg>
                  Signed in securely with email.
                </p>
              </section>
            </div>

            <div className="section-heading">
              <div>
                <h2>Saved for your celebration.</h2>
                <p>Your favourite designs, saved in this browser.</p>
              </div>
              <a href="#saved">
                View all{" "}
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </a>
            </div>
            <div id="recent-designs" className="saved-grid" aria-live="polite">
              <LoadingSkeleton label="Loading your saved designs…" />
            </div>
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
              <Link href="/e-invitations/">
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
              <span className="eyebrow">Your invitation collection</span>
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
              <Link className="button button-primary" href="/e-invitations/">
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
                  "Your personalised designs stay in your cart until you’re ready. Completed purchases are recorded in your order history."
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
            <div id="account-orders" aria-live="polite">
              <LoadingSkeleton label="Loading your purchase history…" />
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
              <strong>About your purchases</strong>
              <p>
                {environment === "staging"
                  ? "Test payments are recorded here for checking the checkout experience. They do not charge real money or start delivery."
                  : "Keep your order ID handy when contacting us about a purchase."}
              </p>
            </div>
          </section>

          <section
            id="panel-settings"
            data-panel="settings"
            aria-label="Account and browser preferences"
            hidden={true}
          >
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
              <p className="account-security-note">
                Your email is verified. No password to remember.
              </p>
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
                  <LiveLink id="browse-preference" href="/e-invitations/">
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
            <span>Rooted in tradition. Made personal.</span>
            <Link href="/help/">Help centre</Link>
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
    </div>
  );
}
