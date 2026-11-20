import Link from "next/link";
import { CheckoutExtras, ShippingFields } from "./CheckoutExtras";

export function CheckoutDetailsDialog() {
  return (
    <dialog
      id="cart-details-dialog"
      className="cart-details-dialog"
      aria-labelledby="cart-details-dialog-title"
      aria-describedby="cart-details-dialog-description"
    >
      <header className="cart-details-dialog-header">
        <div>
          <h2 id="cart-details-dialog-title">Your details</h2>
          <p id="cart-details-dialog-description">
            For your invitation, delivery and order updates.
          </p>
        </div>
        <button
          type="button"
          className="cart-details-close"
          data-close-details
          aria-label="Close details"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </header>
      <form id="cart-contact-form" noValidate>
        <fieldset
          className="cart-details-dialog-body"
          aria-label="Contact and invoice details"
        >
          <div className="cart-contact-fields">
            <label className="cart-field" htmlFor="cart-name">
              <span>Full name</span>
              <input
                id="cart-name"
                name="name"
                autoComplete="name"
                maxLength={120}
                required
                aria-describedby="cart-name-error"
              />
              <span className="cart-field-error" id="cart-name-error" />
            </label>
            <label className="cart-field" htmlFor="cart-email">
              <span>Email address</span>
              <input
                id="cart-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                aria-describedby="cart-email-error"
              />
              <span className="cart-field-error" id="cart-email-error" />
            </label>
            <label className="cart-field" htmlFor="cart-phone">
              <span>WhatsApp mobile number</span>
              <input
                id="cart-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+91"
                maxLength={25}
                required
                aria-describedby="cart-phone-hint cart-phone-error"
              />
              <small id="cart-phone-hint">
                For numbers outside India, include the country code.
              </small>
              <span className="cart-field-error" id="cart-phone-error" />
            </label>
          </div>
          <CheckoutExtras />
          <ShippingFields />
          <p className="cart-privacy-note">
            Details stay in this tab for now.{" "}
            <Link href="/privacy/">Privacy policy</Link>
          </p>
        </fieldset>
        <footer className="cart-details-dialog-footer">
          <p id="cart-details-error" className="sr-only" />
          <p id="cart-details-save-status" className="sr-only" role="status" />
          <div className="cart-details-dialog-actions">
            <button
              type="button"
              className="button button-outline"
              data-close-details
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button button-primary"
              id="cart-save-details"
            >
              <span data-save-label>Save details</span>
              <span data-save-arrow aria-hidden="true">
                →
              </span>
              <span className="cart-save-spinner" aria-hidden="true" hidden />
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
