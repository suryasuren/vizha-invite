import { checkoutStates } from "../cart/checkout-options";
import { BackdropFilters } from "../storefront/BackdropFilters";
import { heroSourceSet } from "../storefront/hero-slides";
import Link from "next/link";

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12h16m-6-6 6 6-6 6" />
    </svg>
  );
}

const formats = [
  {
    image: "mandap",
    name: "E-invites",
    title: "Digital invitations",
    description: "Personalise your invite in one of six languages.",
    icon: "M3 6h18v13H3z M3 7l9 7 9-7 M3 19l6-7 M21 19l-6-7",
  },
  {
    image: "reel",
    name: "Video",
    title: "Video invitations",
    description: null,
    icon: "M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Z M10 8.5l5.5 3.5-5.5 3.5Z",
  },
  {
    image: "globe",
    name: "Websites",
    title: "Wedding websites",
    description: null,
    icon: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z M3 12h18 M12 3q-8 9 0 18 8-9 0-18Z",
  },
  {
    image: "cinema",
    name: "3D films",
    title: "3D video invitations",
    description: null,
    icon: "M12 2l9 5v10l-9 5-9-5V7Z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5",
  },
  {
    image: "doorway",
    name: "3D walk-ins",
    title: "3D walk-in invites",
    description: null,
    icon: "M4 21V10a8 8 0 0 1 16 0v11 M8 21V10a4 4 0 0 1 8 0v11 M2 21h20 M12 6v15",
  },
] as const;

function LoginStory() {
  return (
    <section
      className="login-story"
      aria-label="Vizha Invites digital collection"
    >
      <button className="login-skip login-playback" type="button">
        Pause slideshow
      </button>
      <div className="login-scenery" aria-hidden="true">
        <BackdropFilters />
        <picture>
          <source
            type="image/avif"
            sizes="(max-width: 800px) min(41vw, 240px), min(37vw, 51svh, 470px)"
            srcSet={heroSourceSet("mandap")}
          />
          <img
            alt=""
            width={1536}
            height={1024}
            data-active="true"
            fetchPriority="high"
            decoding="async"
            src="/assets/hero-mandap.webp"
            style={{
              filter: "url(#hero-peach)",
              clipPath: "inset(2%)",
              scale: 1.12,
            }}
          />
        </picture>
        {formats.slice(1).map(({ image }) => (
          <img
            key={image}
            alt=""
            width={960}
            height={640}
            data-active="false"
            fetchPriority="low"
            decoding="async"
            data-src={`/login/${image}.webp`}
          />
        ))}
      </div>
      <div className="login-copy">
        <div className="login-phrases">
          {formats.map(({ image, title, description }, index) => (
            <div
              key={image}
              data-active={index === 0}
              aria-hidden={index !== 0}
            >
              <h2>{title}</h2>
              <p>{description ?? <span>Coming soon</span>}</p>
            </div>
          ))}
        </div>
        <Link className="login-explore" href="/e-invitations/" prefetch={false}>
          Browse e-invites <Arrow />
        </Link>
      </div>
      <div
        className="login-controls"
        role="group"
        aria-label="Digital invitation formats"
      >
        {formats.map(({ image, name, title, description, icon }, index) => (
          <button
            type="button"
            key={image}
            data-format={image}
            aria-label={`Show ${title.toLowerCase()}${description ? "" : ", coming soon"}`}
            aria-pressed={index === 0}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={icon} />
            </svg>
            {name}
          </button>
        ))}
      </div>
    </section>
  );
}

export function LoginView() {
  return (
    <div className="login-page">
      <a className="login-skip" href="#auth-title">
        Skip to sign in
      </a>
      <main className="login-layout">
        <LoginStory />
        <div className="login-form-column">
          <section className="login-card" aria-label="Log in or sign up">
            <Link
              className="login-brand"
              href="/"
              aria-label="Vizha Invites home"
            >
              <img
                src="/login/vizha-emblem.webp"
                alt=""
                width={34}
                height={40}
              />
              <span>
                Vizha <span>Invites</span>
              </span>
            </Link>
            <div id="auth-panel">
              <h1 id="auth-title" tabIndex={-1}>
                Welcome back
              </h1>
              <p className="login-intro" id="auth-intro">
                We’ll email you a one-time code.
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
                    placeholder="you@example.com"
                    required
                    maxLength={254}
                    aria-describedby="auth-intro email-error"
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
                  <span>Continue with email</span>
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
            </div>
            <div className="login-caption">
              <span>New to Vizha?</span>
              <button type="button" id="create-account">
                Create an account
              </button>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
