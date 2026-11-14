import { checkoutStates } from "../cart/checkout-options";
import Link from "next/link";

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12h16m-6-6 6 6-6 6" />
    </svg>
  );
}

function Flower({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 160 160" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 45} 80 80)`}>
          <path d="M80 80C55 61 60 27 80 7c20 20 25 54 0 73Z" />
          <path d="M80 80V7M80 55 67 37M80 43l12-18" />
        </g>
      ))}
    </svg>
  );
}

function FormatIcon({ type }: { type: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true">
      {type === "digital" ? (
        <>
          <rect x="3" y="6" width="22" height="16" rx="2" />
          <path d="m4 7 10 8L24 7" />
        </>
      ) : type === "print" ? (
        <>
          <path d="M8 10V4h12v6M8 20H4V10h20v10h-4" />
          <path d="M8 16h12v9H8zM8 13h2" />
        </>
      ) : type === "video" ? (
        <>
          <rect x="4" y="4" width="20" height="20" rx="2" />
          <path d="m11 9 7 5-7 5Z" />
        </>
      ) : (
        <>
          <rect x="3" y="4" width="22" height="16" rx="1" />
          <path d="M14 20v4m-5 0h10" />
        </>
      )}
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg className="login-google-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.23c1.89-1.74 2.99-4.3 2.99-7.36Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.96-.9 6.61-2.41l-3.23-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.41 13.92a6 6 0 0 1 0-3.84V7.49H3.07a10 10 0 0 0 0 9.02l3.34-2.59Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.96c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.62 9.62 0 0 0 12 2a10 10 0 0 0-8.93 5.49l3.34 2.59A5.98 5.98 0 0 1 12 5.96Z"
      />
    </svg>
  );
}

export function LoginView() {
  return (
    <div className="login-page">
      <a className="login-skip" href="#auth-title">
        Skip to sign in
      </a>
      <div className="login-scenery" aria-hidden="true">
        <svg
          className="login-bottom-wave"
          viewBox="0 0 1440 180"
          preserveAspectRatio="none"
        >
          <path
            d="M0 158C190 90 290 195 494 146s248-7 389 7 189-25 292-79S1335 18 1440 0v180H0Z"
            fill="#efd0d2"
            opacity=".56"
          />
          <path
            d="M883 153c141 14 189-25 292-79S1335 18 1440 0"
            stroke="#cba456"
            strokeWidth="1"
            fill="none"
          />
        </svg>
        <div className="login-branch login-branch-green">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="login-branch login-branch-shadow">
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
      </div>
      <main className="login-layout">
        <section className="login-story" aria-labelledby="story-title">
          <p className="login-eyebrow">Welcome to Vizha Invites</p>
          <h2 id="story-title">
            Create &amp; Share
            <br />
            Beautiful Invitations
            <br />
            <em>for Every Celebration.</em>
          </h2>
          <p className="login-story-intro">
            A simple way to design, customise and share digital invitations in
            your language.
          </p>
          <ul className="login-formats" aria-label="Invitation formats">
            {[
              { type: "digital", first: "Digital", second: "Invites" },
              { type: "print", first: "Printed", second: "Cards" },
              { type: "video", first: "Video", second: "Invites" },
              { type: "web", first: "Wedding", second: "Websites" },
            ].map((format) => (
              <li key={format.type}>
                <FormatIcon type={format.type} />
                <span>
                  {format.first}
                  <br />
                  {format.second}
                </span>
              </li>
            ))}
          </ul>
          <div className="login-art-stage">
            <img
              className="login-showcase"
              src="/login/folded-invitation.webp"
              width={1440}
              height={600}
              fetchPriority="high"
              alt="Ivory folded invitation with a gold lotus, burgundy ribbon, and jasmine flowers"
            />
          </div>
        </section>
        <div className="login-form-column">
          <section className="login-card" aria-label="Log in or sign up">
            <Flower className="login-flower login-flower-top" />
            <Link
              className="login-brand"
              href="/"
              aria-label="Vizha Invites home"
            >
              <img
                src="/assets/vizha-p7-emblem.png"
                alt=""
                width={34}
                height={40}
              />
              <span>
                Vizha <span>Invites</span>
              </span>
            </Link>
            <div id="auth-panel">
              <div className="login-title-wrap">
                <h1 id="auth-title" tabIndex={-1}>
                  Welcome back
                </h1>
                <svg
                  className="login-title-rays"
                  viewBox="0 0 30 30"
                  aria-hidden="true"
                >
                  <path d="m5 11 1-8m7 13 7-7m-2 16 8-1" />
                </svg>
              </div>
              <p className="login-intro" id="auth-intro">
                Sign in or create an account with your email.
              </p>
              <p
                id="login-loading-status"
                className="login-sr-only"
                role="status"
              />
              <p
                id="login-error"
                className="login-field-error"
                role="alert"
                hidden
              />
              <form id="auth-form" noValidate>
                <label htmlFor="email">Email address</label>
                <div className="login-email-field">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m4 7 8 6 8-6" />
                  </svg>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="Enter your email address"
                    required
                    maxLength={254}
                    aria-describedby="preview-note email-error"
                    autoCapitalize="none"
                    spellCheck="false"
                  />
                </div>
                <p id="email-error" className="login-field-error" hidden />
                <button
                  type="submit"
                  className="login-submit submit-button"
                  disabled
                >
                  <span>Continue with Email</span>
                  <Arrow />
                </button>
                <noscript>
                  <p className="login-field-hint">
                    Enable JavaScript to sign in securely.
                  </p>
                </noscript>
              </form>
              <section
                id="verification-step"
                aria-label="Email code verification"
                hidden
              >
                <div className="login-verification-address">
                  <span id="verification-email" />
                  <button type="button" id="change-email">
                    Change email
                  </button>
                </div>
                <p className="login-code-note" id="code-hint">
                  Your code expires in 5 minutes and can be used once. Never
                  share it with anyone.
                </p>
                <form id="code-form" noValidate>
                  <label htmlFor="verification-code">
                    6-digit verification code
                  </label>
                  <input
                    className="login-code-input"
                    id="verification-code"
                    name="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    placeholder="000000"
                    aria-describedby="code-hint code-error"
                  />
                  <p id="code-error" className="login-field-error" hidden />
                  <button type="submit" className="login-submit submit-button">
                    <span>Verify and continue</span>
                    <Arrow />
                  </button>
                </form>
                <div className="login-resend">
                  <span>Didn’t receive an email?</span>
                  <button type="button" id="resend-code">
                    Resend code
                  </button>
                </div>
                <p
                  className="login-resend-status"
                  id="resend-status"
                  role="status"
                />
              </section>

              <section
                id="profile-step"
                aria-label="Complete your profile"
                hidden
              >
                <form id="profile-form">
                  <label htmlFor="profile-name">Full name</label>
                  <input
                    className="login-profile-input"
                    id="profile-name"
                    name="name"
                    autoComplete="name"
                    minLength={2}
                    maxLength={100}
                    required
                  />
                  <label htmlFor="profile-email">Verified email address</label>
                  <input
                    className="login-profile-input"
                    id="profile-email"
                    type="email"
                    readOnly
                    autoComplete="email"
                  />
                  <div className="login-profile-grid">
                    <div>
                      <label htmlFor="profile-mobile">Mobile number</label>
                      <input
                        className="login-profile-input"
                        id="profile-mobile"
                        type="tel"
                        autoComplete="tel"
                        placeholder="+91"
                        maxLength={20}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="profile-state">
                        State / Union territory
                      </label>
                      <select
                        className="login-profile-input"
                        id="profile-state"
                        autoComplete="address-level1"
                        defaultValue=""
                        required
                      >
                        <option value="" disabled>
                          Select your state
                        </option>
                        {checkoutStates.map((state) => (
                          <option key={state} value={state}>
                            {state}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <label className="login-whatsapp-check">
                    <input
                      id="profile-same-whatsapp"
                      type="checkbox"
                      defaultChecked
                    />{" "}
                    Use this mobile number for WhatsApp
                  </label>
                  <div id="profile-whatsapp-field" hidden>
                    <label htmlFor="profile-whatsapp">
                      WhatsApp mobile number
                    </label>
                    <input
                      className="login-profile-input"
                      id="profile-whatsapp"
                      type="tel"
                      autoComplete="off"
                      placeholder="+91"
                      maxLength={20}
                    />
                  </div>
                  <p className="login-field-hint">
                    Use a 10-digit Indian mobile number, or include the country
                    code. These numbers are contact details and aren’t verified
                    for sign-in.
                  </p>
                  <button className="login-submit submit-button" type="submit">
                    <span>Create my account</span>
                    <Arrow />
                  </button>
                </form>
              </section>

              <section
                className="login-complete"
                id="complete-step"
                aria-label="Sign-in complete"
                hidden
              >
                <svg
                  className="login-complete-check"
                  viewBox="0 0 40 40"
                  aria-hidden="true"
                >
                  <circle cx="20" cy="20" r="18" pathLength="1" />
                  <path d="m12 20 5 5 11-11" pathLength="1" />
                </svg>
                <p
                  id="login-success-message"
                  className="login-success-message"
                  role="status"
                >
                  Taking you to the home page…
                </p>
                <div className="login-success-progress" aria-hidden="true">
                  <span />
                </div>
                <Link className="login-submit submit-button" href="/" replace>
                  Continue to home <Arrow />
                </Link>
                <p className="login-success-note">
                  You’re securely signed in to your account.
                </p>
              </section>

              <div id="login-alternatives">
                <div className="login-divider">
                  <span>OR</span>
                </div>
                <button
                  className="login-google"
                  id="google-signin"
                  disabled
                  type="button"
                  aria-describedby="google-status"
                >
                  <GoogleMark />
                  <span>Google sign-in · Coming later</span>
                </button>
                <p
                  id="google-status"
                  className="login-google-status"
                  role="status"
                  hidden
                />
              </div>
            </div>
            <p className="login-trust-note" id="preview-note">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m12 3 8 4v5c0 5-8 9-8 9s-8-4-8-9V7Z" />
                <path d="m8 12 3 3 5-6" />
              </svg>
              <span>We’ll email a secure code. No password to remember.</span>
            </p>
          </section>
          <div className="login-caption">
            <span>New to Vizha Invites?</span>
            <button type="button" id="create-account">
              Create an account <Arrow />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
