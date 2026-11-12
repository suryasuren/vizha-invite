import Link from "next/link";

export function LoginView() {
  return (
    <>
      <a className="skip-link" href="#auth-title">
        Skip to sign in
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

        <symbol id="check" viewBox="0 0 24 24">
          <path d="m5 12 4 4L19 6"></path>
        </symbol>

        <symbol id="mail" viewBox="0 0 24 24">
          <rect x="3" y="5" width={18} height={14} rx="3"></rect>
          <path d="m4 7 8 6 8-6"></path>
        </symbol>

        <symbol id="lock" viewBox="0 0 24 24">
          <rect x="5" y="10" width={14} height={11} rx="3"></rect>
          <path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v2"></path>
        </symbol>
      </svg>
      <div className="page-shell">
        <header className="page-top">
          <Link href="/" className="back-link">
            <svg aria-hidden="true">
              <use href="#arrow"></use>
            </svg>{" "}
            Back to invitations
          </Link>
          <span>A LITTLE TRADITION. A BEAUTIFUL BEGINNING.</span>
        </header>

        <main className="auth-card">
          <section className="brand-story" aria-labelledby="story-title">
            <img
              className="story-image"
              src="/assets/vow-and-bloom/tamil-paper-keepsake.webp"
              alt={
                "An original Tamil wedding invitation with jasmine flowers, a maroon envelope and a gold lotus seal"
              }
              width={900}
              height={1125}
              fetchPriority="high"
            />

            <Link className="brand" href="/" aria-label="Vizha Invites home">
              <span className="brand-mark">
                <img
                  src="/assets/vizha-mark.svg"
                  alt=""
                  width={64}
                  height={64}
                />
              </span>
              <span>
                Vizha <strong>Invites</strong>
                <small>Your celebration. Beautifully invited.</small>
              </span>
            </Link>

            <div className="story-copy">
              <span className="eyebrow">YOUR PEOPLE. YOUR TRADITIONS.</span>

              <h2 id="story-title">
                Every beautiful beginning
                <br /> starts with <em>you.</em>
              </h2>

              <p>For the moments you can’t wait to share.</p>

              <ul>
                <li>
                  <svg aria-hidden="true">
                    <use href="#check"></use>
                  </svg>{" "}
                  Original designs, rooted in tradition
                </li>

                <li>
                  <svg aria-hidden="true">
                    <use href="#check"></use>
                  </svg>{" "}
                  Invitations in the language of home
                </li>

                <li>
                  <svg aria-hidden="true">
                    <use href="#check"></use>
                  </svg>{" "}
                  Five digital ways to celebrate
                </li>
              </ul>
            </div>
          </section>

          <section
            className="auth-side"
            aria-label="Your Vizha Invites account"
          >
            <div
              className="auth-tabs"
              role="tablist"
              aria-label="Account options"
            >
              <button
                id="login-tab"
                role="tab"
                aria-selected="true"
                aria-controls="auth-panel"
                tabIndex={0}
                data-mode="login"
              >
                Log in
              </button>

              <button
                id="create-tab"
                role="tab"
                aria-selected="false"
                aria-controls="auth-panel"
                tabIndex={-1}
                data-mode="create"
              >
                Create account
              </button>
            </div>

            <div id="auth-panel" role="tabpanel" aria-labelledby="login-tab">
              <div className="welcome-mark">
                <svg aria-hidden="true">
                  <use href="#lotus"></use>
                </svg>
              </div>

              <span className="eyebrow" id="auth-eyebrow">
                YOUR NEXT BEAUTIFUL BEGINNING
              </span>

              <h1 id="auth-title" tabIndex={-1}>
                Welcome back.
              </h1>

              <p className="auth-intro" id="auth-intro">
                A little closer to celebrating your way.
              </p>

              <form id="auth-form" noValidate={true}>
                <label htmlFor="email">Email address</label>

                <div className="email-field">
                  <svg aria-hidden="true">
                    <use href="#mail"></use>
                  </svg>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@example.com"
                    required={true}
                    maxLength={254}
                    aria-describedby="email-hint email-error"
                    autoCapitalize="none"
                    spellCheck="false"
                  />
                </div>

                <p id="email-error" className="field-error" hidden={true}></p>

                <p id="email-hint" className="field-hint">
                  One email. One code. No password to remember.
                </p>

                <button type="submit" className="submit-button" disabled={true}>
                  <span>Continue to code preview</span>
                  <svg aria-hidden="true">
                    <use href="#arrow"></use>
                  </svg>
                </button>
              </form>

              <section
                id="verification-step"
                aria-label="Code verification preview"
                hidden={true}
              >
                <div className="verification-address">
                  <span id="verification-email"></span>
                  <button type="button" id="change-email">
                    Change email
                  </button>
                </div>

                <p className="demo-code-note" id="code-hint">
                  No email has been sent. Try this preview with code{" "}
                  <strong>123456</strong>. It expires after 5 minutes.
                </p>

                <form id="code-form" noValidate={true}>
                  <label htmlFor="verification-code">
                    6-digit verification code
                  </label>

                  <input
                    className="code-input"
                    id="verification-code"
                    name="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required={true}
                    placeholder="000000"
                    aria-describedby="code-hint code-error"
                  />

                  <p id="code-error" className="field-error" hidden={true}></p>

                  <button type="submit" className="submit-button">
                    <span>Verify preview code</span>
                    <svg aria-hidden="true">
                      <use href="#arrow"></use>
                    </svg>
                  </button>
                </form>

                <div className="resend-row">
                  <span>Need another try?</span>
                  <button type="button" id="resend-code">
                    Reset preview code
                  </button>
                </div>

                <p
                  className="resend-status"
                  id="resend-status"
                  role="status"
                ></p>
              </section>

              <section
                className="auth-complete"
                id="complete-step"
                aria-label="Verification preview complete"
                hidden={true}
              >
                <div className="complete-check">
                  <svg aria-hidden="true">
                    <use href="#check"></use>
                  </svg>
                </div>

                <p>
                  {
                    "This is a demonstration of the sign-in journey. You’re not signed in, and no account has been created."
                  }
                </p>

                <Link className="submit-button" href="/account/">
                  Explore account preview{" "}
                  <svg aria-hidden="true">
                    <use href="#arrow"></use>
                  </svg>
                </Link>

                <button
                  className="restart-link"
                  type="button"
                  id="restart-login"
                >
                  Try the login flow again
                </button>
              </section>

              <p className="preview-note" id="preview-note">
                <span>UI preview</span> No email is sent. No account is created.
              </p>

              <div className="guest-divider">
                <span>or take a look around</span>
              </div>

              <Link className="guest-link" href="/#collection">
                Continue as guest{" "}
                <svg aria-hidden="true">
                  <use href="#arrow"></use>
                </svg>
              </Link>
            </div>

            <p className="privacy-note">
              <svg aria-hidden="true">
                <use href="#lock"></use>
              </svg>{" "}
              Your email isn’t sent or saved in this preview.
            </p>
          </section>
        </main>

        <footer className="page-footer">
          <span>Made for our traditions. Made for your moments.</span>
          <span>Vizha Invites</span>
        </footer>
      </div>
    </>
  );
}
