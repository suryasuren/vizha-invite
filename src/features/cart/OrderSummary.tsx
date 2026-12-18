import Link from "next/link";

export function OrderSummary() {
  return (
    <aside className="cart-summary" aria-labelledby="cart-summary-title">
      <header className="cart-summary-heading">
        <div>
          <h2 id="cart-summary-title">Order summary</h2>
          <p id="cart-total" aria-live="polite" aria-atomic="true">
            <span className="vz-skeleton-block" aria-hidden="true">
              &nbsp;
            </span>
          </p>
          <p id="cart-total-label">Total including GST</p>
        </div>
        <img
          src="/assets/order-envelope.webp"
          width="136"
          height="136"
          alt=""
        />
      </header>
      <dl className="cart-totals">
        <div>
          <dt>Subtotal</dt>
          <dd id="cart-subtotal">—</dd>
        </div>
        <div id="cart-digital-delivery-row" className="cart-delivery-total">
          <dt>Digital delivery</dt>
          <dd>Included</dd>
        </div>
        <div id="cart-shipping-row" className="cart-delivery-total" hidden>
          <dt>Shipping</dt>
          <dd>Calculated at checkout</dd>
        </div>
        <div id="cart-discount-row" hidden>
          <dt>
            Discount{" "}
            <button type="button" id="cart-remove-coupon">
              Remove
            </button>
          </dt>
          <dd id="cart-discount">—</dd>
        </div>
        <div>
          <dt id="cart-tax-label">GST (18%)</dt>
          <dd id="cart-tax">—</dd>
        </div>
      </dl>
      <p id="cart-shipping-note" hidden>
        Shipping is not included in this estimate.
      </p>
      <details className="cart-coupon-disclosure">
        <summary>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 13 13 3h7a1 1 0 0 1 1 1v7L11 21a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3Z" />
            <circle cx="16.5" cy="7.5" r="1.25" />
          </svg>
          <span>Apply coupon</span>
          <svg
            className="cart-coupon-chevron"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="m7 10 5 5 5-5" />
          </svg>
        </summary>
        <form id="cart-coupon-form" noValidate>
          <label className="sr-only" htmlFor="cart-coupon">
            Coupon code
          </label>
          <div className="cart-coupon-input">
            <input
              id="cart-coupon"
              name="coupon"
              autoComplete="off"
              maxLength={40}
              placeholder="Enter code"
              aria-describedby="cart-coupon-status"
            />
            <button className="button cart-coupon-apply" type="submit">
              Apply
            </button>
          </div>
          <p id="cart-coupon-status" role="status" aria-live="polite" />
        </form>
      </details>
      <button
        id="cart-pay"
        className="button cart-pay"
        type="button"
        aria-describedby="cart-payment-status"
        disabled
      >
        <span id="cart-pay-lock" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="4" y="10" width="16" height="12" rx="3" />
            <path d="M7 10V7a5 5 0 0 1 10 0v3" />
          </svg>
        </span>
        <span id="cart-pay-label">Pay securely</span>
      </button>
      <p id="cart-payment-status" role="status" aria-live="polite" />
      <button
        id="cart-check-payment"
        className="text-link"
        type="button"
        hidden
      >
        Check payment status
      </button>
      <p className="cart-payment-note">
        Razorpay test mode · No charge or delivery.
        <br />
        Paying saves your order and shares your contact details with Razorpay.{" "}
        <Link href="/privacy/">Privacy details</Link>
      </p>
    </aside>
  );
}
