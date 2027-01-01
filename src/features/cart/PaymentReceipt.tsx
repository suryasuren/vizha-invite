import "./payment-receipt.css";

export function PaymentReceipt() {
  return (
    <section
      className="payment-receipt"
      id="payment-receipt"
      aria-labelledby="receipt-title"
      hidden
    >
      <div className="receipt-links">
        <span id="receipt-test">Test mode</span>
        <a id="receipt-order" href="/account/#orders">
          View your order
          <svg aria-hidden="true">
            <use href="#i-arrow" />
          </svg>
        </a>
      </div>
      <div className="receipt-art" aria-hidden="true">
        <svg viewBox="0 0 232 132" fill="none">
          <path
            fill="#cc913a"
            d="M29 37q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11ZM202 68q1 9 8 10-7 1-8 10-1-9-8-10 7-1 8-10ZM171 12q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7ZM49 95q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7Z"
          />
          <path
            stroke="#d28388"
            strokeWidth="3"
            strokeLinecap="round"
            d="m57 22 5 6m125 16 6-5M28 83l7-2m152 26 5 3"
          />
          <g fill="#e7b967">
            <circle cx="82" cy="11" r="2" />
            <circle cx="48" cy="64" r="2.5" />
            <circle cx="215" cy="47" r="2.5" />
          </g>
        </svg>
        <img
          src="/assets/order-envelope.webp"
          width="132"
          height="132"
          alt=""
        />
        <svg className="receipt-check" viewBox="0 0 32 32">
          <path
            d="m9 16 5 5 10-11"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <h1 id="receipt-title" tabIndex={-1}>
        Payment successful.
      </h1>
      <p id="receipt-summary" />
      <dl>
        <div>
          <dt>Order ID</dt>
          <dd id="receipt-reference" />
        </div>
        <div id="receipt-amount">
          <dt>Total including GST</dt>
          <dd />
        </div>
      </dl>
      <a id="receipt-download" download hidden>
        <svg aria-hidden="true">
          <use href="#i-download" />
        </svg>
        Download invoice
      </a>
      <p id="receipt-notice">
        No money was charged. View your order for delivery details.
      </p>
    </section>
  );
}
