import Link from "next/link";

export function OrderSummary() {
  return (
    <aside className="cart-summary" aria-labelledby="cart-summary-title">
      <svg
        className="cart-summary-crown"
        viewBox="0 0 360 66"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          className="cart-summary-arch"
          d="M1 66V51Q1 31 27 31C34 10 86 19 131 12Q166 7 180 2Q194 7 229 12C274 19 326 10 333 31Q359 31 359 51V66"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <svg
        className="cart-summary-bell"
        viewBox="0 0 32 54"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M16 1v23" />
        <path d="M13 24a3 3 0 0 1 6 0" />
        <path
          className="cart-bell-body"
          d="M8 38c2-2 2-5 2-8a6 6 0 0 1 12 0c0 3 0 6 2 8l2 3H6l2-3Z"
        />
        <path d="M6 42h20m-13 3a3 3 0 0 0 6 0" />
      </svg>
      <header className="cart-summary-heading">
        <svg aria-hidden="true">
          <use href="#i-bag" />
        </svg>
        <h2 id="cart-summary-title">Order summary</h2>
      </header>
      <div className="cart-summary-paper">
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
          <div className="cart-total">
            <dt id="cart-total-label">Total</dt>
            <dd id="cart-total">—</dd>
          </div>
        </dl>
        <p className="cart-tax-note">
          GST is added to the item subtotal. All amounts in INR.
          <span id="cart-shipping-note" hidden>
            {" "}
            Shipping is not included in this estimate.
          </span>
        </p>
        <details className="cart-coupon-disclosure" open>
          <summary>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V7Z" />
              <path d="M15 8v2m0 3v2m0 2v1" />
            </svg>
            <span>Have a coupon?</span>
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
              <button
                className="button button-outline cart-gold-action cart-coupon-apply"
                type="submit"
              >
                <span className="cart-action-label">Apply</span>
              </button>
            </div>
            <p id="cart-coupon-status" role="status" aria-live="polite" />
          </form>
        </details>
        <button
          className="button button-primary cart-review cart-gold-action"
          type="button"
        >
          <span className="cart-action-label">
            Review order <span aria-hidden="true">→</span>
          </span>
        </button>
        <p id="cart-review-status" role="status" aria-live="polite" />
        <div id="cart-reviewed" hidden>
          <p id="cart-reviewed-details" />
          <button
            id="cart-pay"
            className="button button-primary"
            type="button"
            aria-describedby="cart-payment-status"
            disabled
          >
            Pay securely · Test mode
          </button>
        </div>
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
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="5" y="10" width="14" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
          </svg>
          <span>
            Razorpay Test Mode. No real money is charged and no live delivery is
            started. Reviewing your order does not start a payment. Selecting
            Pay saves your order on our server and shares contact details with
            Razorpay. <Link href="/privacy/">Privacy details</Link>.
          </span>
        </p>
      </div>
      <div className="cart-summary-flourish" aria-hidden="true">
        <span />
        <svg>
          <use href="#i-lotus" />
        </svg>
        <span />
      </div>
    </aside>
  );
}
