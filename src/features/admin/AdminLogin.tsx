"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useRef, useEffect, type FormEvent } from "react";
import { AdminBrand } from "./AdminBrand";
import { adminAPI, errorMessage } from "./api";

export function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOTP] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  async function sendCode() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await adminAPI("/api/auth/email-otp/send-verification-otp/", "POST", {
        email: email.trim(),
        type: "sign-in",
      });
      setStep("code");
      setOTP("");
      setResendAt(Date.now() + 60000);
      setNow(Date.now());
      setNotice("A six-digit code has been sent. It expires in five minutes.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (step === "email") return sendCode();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await adminAPI("/api/auth/sign-in/email-otp/", "POST", {
        email: email.trim(),
        otp,
      });
      await adminAPI("/api/admin/session/");
      router.replace("/admin/");
      router.refresh();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }
  return (
    <main className="admin-login">
      <header>
        <AdminBrand />
        <Link href="/">View storefront</Link>
      </header>
      <div className="admin-login-grid">
        <section className="admin-login-intro" aria-label="Template workspace">
          <p className="admin-kicker">The invitation workspace</p>
          <p className="admin-login-statement">
            Every celebration
            <br />
            starts with a design.
          </p>
          <p>
            One place for your original templates.
            <br />
            Upload, organise, and keep the details in order.
          </p>
          <div className="admin-login-note">
            <span>Made for beautiful beginnings.</span>
            <span>Vizha Invites</span>
          </div>
        </section>
        <section className="admin-login-form">
          <span className="admin-access-label">Admin access</span>
          <h1>{step === "email" ? "Sign in to Vizha" : "Check your email"}</h1>
          <p>
            {step === "email" ? (
              "Use your approved email address to access the template library."
            ) : (
              <>
                Enter the code sent to <strong>{email}</strong>.
              </>
            )}
          </p>
          <form onSubmit={submit} aria-busy={busy}>
            {step === "email" ? (
              <label>
                Email address
                <input
                  autoComplete="email"
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={busy}
                />
              </label>
            ) : (
              <label>
                Verification code
                <input
                  ref={codeRef}
                  autoComplete="one-time-code"
                  name="otp"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOTP(e.target.value.replace(/\D/g, ""))}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "admin-login-error" : undefined}
                  disabled={busy}
                />
              </label>
            )}
            {error && (
              <p id="admin-login-error" className="admin-error" role="alert">
                {error}
              </p>
            )}
            <p className="admin-form-notice" role="status">
              {notice}
            </p>
            <button className="admin-primary" disabled={busy}>
              {busy
                ? step === "email"
                  ? "Sending code…"
                  : "Verifying…"
                : step === "email"
                  ? "Continue with email"
                  : "Sign in"}
            </button>
            {step === "code" && (
              <div className="admin-login-actions">
                <button
                  type="button"
                  disabled={busy || now < resendAt}
                  onClick={sendCode}
                >
                  {now < resendAt
                    ? `Resend in ${Math.ceil((resendAt - now) / 1000)}s`
                    : "Resend code"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setStep("email");
                    setError("");
                    setNotice("");
                  }}
                >
                  Change email
                </button>
              </div>
            )}
          </form>
          <p className="admin-login-footnote">
            Access is limited to approved administrators.
            <br />
            Contact your workspace owner if you need access.
          </p>
        </section>
      </div>
      <footer>
        Vizha Invites <span>Private admin workspace</span>
      </footer>
    </main>
  );
}
