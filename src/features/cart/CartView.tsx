import Link from "next/link";
import { OrderSummary } from "./OrderSummary";
import { PaymentReceipt } from "./PaymentReceipt";
import "./checkout-details.css";
import "./invitation-preview.css";
import { SiteShell } from "@/components/site/SiteShell";

export function CartView({ signedOut = false }: { signedOut?: boolean }) {
  return (
    <SiteShell active="/cart/" showHeader>
      <main id="main" className="cart-page" tabIndex={-1}>
        <header className="cart-page-heading">
          <div>
            <h1>Your cart</h1>
            <p>Review your personalised invitations before checkout.</p>
          </div>
          <Link className="text-link" href="/e-invitations/">
            Explore invitations <span aria-hidden="true">→</span>
          </Link>
        </header>
        <PaymentReceipt />
        <p id="cart-status" role="status" aria-live="polite" />
        <div id="cart-load-state">
          {signedOut ? (
            <section className="cart-empty">
              <h2>Sign in to see your cart</h2>
              <p>Your invitations are saved to your account.</p>
              <a className="button button-primary" href="/login/?next=/cart/">
                Continue to sign in
              </a>
            </section>
          ) : (
            <p className="vz-sr-only" role="status">
              Loading your invitations…
            </p>
          )}
          <noscript>
            Enable JavaScript to view invitations saved to your account.
          </noscript>
        </div>
        <div
          className="cart-layout"
          id="cart-layout"
          hidden={signedOut}
          inert={!signedOut}
          aria-busy={!signedOut}
          data-cart-loading={signedOut ? undefined : ""}
        >
          <div className="cart-main-column">
            <section
              aria-labelledby="cart-items-title"
              className="cart-designs"
            >
              <div className="cart-section-heading">
                <h2 id="cart-items-title">Your invitations</h2>
                <span id="cart-item-count" />
              </div>
              <ul className="cart-items" id="cart-items">
                {!signedOut && (
                  <li className="cart-item" aria-hidden="true">
                    <div className="cart-art">
                      <div
                        className="cart-artwork vz-skeleton-block"
                        style={{ aspectRatio: "2 / 3" }}
                      />
                    </div>
                    <div className="cart-item-copy">
                      <h3>
                        <span className="vz-skeleton-block">&nbsp;</span>
                      </h3>
                      <p>
                        <span
                          className="vz-skeleton-block"
                          style={{ width: "70%" }}
                        >
                          &nbsp;
                        </span>
                      </p>
                      <p>
                        <span
                          className="vz-skeleton-block"
                          style={{ width: "85%" }}
                        >
                          &nbsp;
                        </span>
                      </p>
                      <strong>
                        <span
                          className="vz-skeleton-block"
                          style={{ width: "80px" }}
                        >
                          &nbsp;
                        </span>
                      </strong>
                    </div>
                    <div className="cart-item-actions">
                      <span
                        className="vz-skeleton-block"
                        style={{ width: 44, height: 44 }}
                      />
                      <span
                        className="vz-skeleton-block"
                        style={{ width: 44, height: 44 }}
                      />
                    </div>
                  </li>
                )}
              </ul>
            </section>
            <div className="cart-checkout-details" id="cart-delivery-note">
              <img
                src="/assets/favourites-envelope.webp"
                alt=""
                width="52"
                height="52"
              />
              <p>
                Only approved test accounts receive invitations by email.
                <strong id="cart-delivery-email">
                  <span className="vz-skeleton-block" aria-hidden="true">
                    &nbsp;
                  </span>
                </strong>
              </p>
            </div>
            <p id="cart-profile-required" hidden>
              <Link href="/account/">Complete your profile</Link> before
              checkout.
            </p>
          </div>
          <OrderSummary />
        </div>
      </main>
    </SiteShell>
  );
}
