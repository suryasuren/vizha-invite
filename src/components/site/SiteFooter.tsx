import Link from "next/link";
import { FooterSocials } from "./FooterSocials";
import "./footer.css";

// Populate only with the business owner's verified public contact details.
const business = {
  legalName: "",
  gstin: "",
  address: "",
  email: "",
  phone: "",
};

export function SiteFooter() {
  return (
    <>
      <div className="vz-footer-wrap">
        <footer className="vz-footer">
          <div className="vz-footer-grid">
            <div className="vz-footer-brand">
              <Link
                prefetch={false}
                className="vz-footer-name"
                href="/"
                aria-label="Vizha Invites home"
              >
                Vizha <span>Invites</span>
              </Link>
              <p>
                {
                  "Original invitations for South Indian celebrations, previewed in Tamil, Telugu, Kannada, Malayalam, Hindi and English."
                }
              </p>
              <FooterSocials />
            </div>

            <nav aria-label="Shop">
              <h2>Shop</h2>
              <Link prefetch={false} href="/e-invitations/">
                Digital invitations
              </Link>
              <Link prefetch={false} href="/e-invitations/?occasion=wedding">
                Wedding
              </Link>
              <a href="#collection" data-info="printed">
                Printed cards
              </a>
              <a href="#collection" data-info="videos">
                Video invitations
              </a>
              <a href="#collection" data-info="web-invites">
                Wedding websites
              </a>
              <a href="#collection" data-info="language">
                Shop by language
              </a>
            </nav>

            <nav aria-label="Your studio">
              <h2>Your studio</h2>
              <Link prefetch={false} href="/account/">
                My collection
              </Link>
              <Link prefetch={false} href="/account/#saved">
                Saved favourites
              </Link>
              <Link prefetch={false} href="/login/">
                Log in
              </Link>
              <a href="#collection" data-info="how-it-works">
                How it works
              </a>
            </nav>

            <nav aria-label="Help">
              <h2>Help</h2>
              <Link prefetch={false} href="/help/">
                Questions &amp; answers
              </Link>
              <Link prefetch={false} href="/about/">
                About Vizha
              </Link>
              <Link prefetch={false} href="/shipping/">
                Shipping &amp; delivery
              </Link>
              <Link prefetch={false} href="/refunds/">
                Returns &amp; refunds
              </Link>
              <Link prefetch={false} href="/terms/">
                Terms &amp; conditions
              </Link>
              <Link prefetch={false} href="/privacy/">
                Privacy policy
              </Link>
            </nav>
          </div>

          <div className="vz-footer-payment-strip">
            <div className="vz-footer-payment-options">
              <ul aria-label="Planned payment options">
                <li>Razorpay</li>
                <li>UPI</li>
                <li>VISA</li>
                <li>Mastercard</li>
              </ul>
              <span>Razorpay test payments</span>
            </div>
            <p className="vz-footer-india">
              <svg viewBox="0 0 24 16" aria-hidden="true">
                <rect width="24" height="16" rx="2" fill="#fffaf5" />
                <path
                  d="M2 0h20a2 2 0 0 1 2 2v3.3H0V2a2 2 0 0 1 2-2Z"
                  fill="#e6a15d"
                />
                <path
                  d="M0 10.7h24V14a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2Z"
                  fill="#5f8d71"
                />
                <circle
                  cx="12"
                  cy="8"
                  r="1.7"
                  fill="none"
                  stroke="#465b88"
                  strokeWidth="0.7"
                />
              </svg>
              For celebrations across India
            </p>
          </div>

          <div className="vz-footer-bottom vz-footer-business">
            <div className="vz-footer-business-copy">
              <p className="vz-footer-business-name">
                <strong>{business.legalName || "Vizha Invites"}</strong>
                {business.gstin && <span>GSTIN {business.gstin}</span>}
              </p>
              {business.address && <address>{business.address}</address>}
              {(business.email || business.phone) && (
                <div className="vz-footer-contact-links">
                  {business.email && (
                    <a href={`mailto:${business.email}`}>{business.email}</a>
                  )}
                  {business.phone && (
                    <a href={`tel:${business.phone.replace(/[^+\d]/g, "")}`}>
                      {business.phone}
                    </a>
                  )}
                </div>
              )}
              <p className="vz-footer-copyright">
                © 2026 Vizha Invites. Thoughtfully made, beautifully invited.
              </p>
            </div>
            <nav className="vz-footer-legal" aria-label="Legal">
              <Link prefetch={false} href="/privacy/">
                Privacy
              </Link>
              <Link prefetch={false} href="/terms/">
                Terms
              </Link>
              <Link prefetch={false} href="/refunds/">
                Refunds
              </Link>
            </nav>
          </div>
        </footer>
      </div>
    </>
  );
}
