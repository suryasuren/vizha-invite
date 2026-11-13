import { checkoutCountries } from "./checkout-options";

export function CheckoutExtras() {
  return (
    <>
      <div className="cart-location-fields">
        <label className="cart-field" htmlFor="cart-country">
          <span>Country</span>
          <select
            id="cart-country"
            name="country"
            autoComplete="country"
            defaultValue="IN"
            required
            aria-describedby="cart-country-error"
          >
            {checkoutCountries.map(({ code, label }) => (
              <option value={code} key={code}>
                {label}
              </option>
            ))}
          </select>
          <span className="cart-field-error" id="cart-country-error" />
        </label>
        <label
          className="cart-field"
          htmlFor="cart-state"
          id="cart-state-field"
        >
          <span>State / union territory</span>
          <select
            id="cart-state"
            name="state"
            autoComplete="address-level1"
            required
            aria-describedby="cart-state-error"
            defaultValue=""
          >
            <option value="">Select your state</option>
          </select>
          <span className="cart-field-error" id="cart-state-error" />
        </label>
        <label
          className="cart-field"
          htmlFor="cart-region"
          id="cart-region-field"
          hidden
        >
          <span>
            State / region <small>(optional)</small>
          </span>
          <input
            id="cart-region"
            name="region"
            autoComplete="address-level1"
            maxLength={100}
            disabled
            aria-describedby="cart-region-error"
          />
          <span className="cart-field-error" id="cart-region-error" />
        </label>
      </div>
      <p className="cart-field-hint">For your order and invoice.</p>
      <label className="cart-check-option">
        <input
          type="checkbox"
          id="cart-whatsappUpdates"
          name="whatsappUpdates"
        />
        <span>
          Send order updates on WhatsApp{" "}
          <small>Optional. Email remains the primary delivery contact.</small>
        </span>
      </label>
      <div className="cart-invoice">
        <label className="cart-check-option">
          <input
            type="checkbox"
            id="cart-invoiceRequested"
            name="invoiceRequested"
            aria-controls="cart-invoice-fields"
            aria-expanded="false"
          />
          <span>
            I need a GST invoice{" "}
            <small>Add your business name, GSTIN and billing address.</small>
          </span>
        </label>
        <fieldset
          id="cart-invoice-fields"
          className="cart-extra-fields"
          hidden
          disabled
        >
          <legend className="sr-only">GST invoice details</legend>
          <label className="cart-field" htmlFor="cart-company">
            <span>Business name</span>
            <input
              id="cart-company"
              name="company"
              autoComplete="organization"
              maxLength={160}
              required
              aria-describedby="cart-company-error"
            />
            <span className="cart-field-error" id="cart-company-error" />
          </label>
          <label className="cart-field" htmlFor="cart-gstin">
            <span>GSTIN</span>
            <input
              id="cart-gstin"
              name="gstin"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={15}
              required
              aria-describedby="cart-gstin-error"
            />
            <span className="cart-field-error" id="cart-gstin-error" />
          </label>
          <label
            className="cart-field cart-field-wide"
            htmlFor="cart-billingAddress"
          >
            <span>Billing address</span>
            <textarea
              id="cart-billingAddress"
              name="billingAddress"
              autoComplete="billing street-address"
              rows={2}
              maxLength={500}
              required
              aria-describedby="cart-billingAddress-error"
            />
            <span className="cart-field-error" id="cart-billingAddress-error" />
          </label>
        </fieldset>
      </div>
      <p className="cart-verification-note">
        Email and WhatsApp verification will be available when online checkout
        opens.
      </p>
    </>
  );
}

export function DeliveryDetails() {
  return (
    <section
      className="cart-delivery-section"
      aria-labelledby="cart-delivery-title"
    >
      <div className="cart-section-heading">
        <h2 id="cart-delivery-title">Digital delivery</h2>
        <span id="cart-delivery-badge">Included</span>
      </div>
      <p id="cart-delivery-description">
        No shipping address needed for digital invitations. Digital delivery is
        included.
      </p>
    </section>
  );
}

export function ShippingFields() {
  return (
    <fieldset
      id="cart-shipping-fields"
      className="cart-extra-fields"
      hidden
      disabled
    >
      <legend className="sr-only">Printed card delivery address</legend>
      <p className="cart-field-hint cart-field-wide">
        Use the country and state selected above. Shipping is calculated at
        checkout.
      </p>
      <label
        className="cart-field cart-field-wide"
        htmlFor="cart-shippingAddress"
      >
        <span>Delivery address</span>
        <textarea
          id="cart-shippingAddress"
          name="shippingAddress"
          form="cart-contact-form"
          autoComplete="shipping street-address"
          rows={2}
          maxLength={500}
          required
          aria-describedby="cart-shippingAddress-error"
        />
        <span className="cart-field-error" id="cart-shippingAddress-error" />
      </label>
      <label className="cart-field" htmlFor="cart-shippingCity">
        <span>Town / city</span>
        <input
          id="cart-shippingCity"
          name="shippingCity"
          form="cart-contact-form"
          autoComplete="shipping address-level2"
          maxLength={100}
          required
          aria-describedby="cart-shippingCity-error"
        />
        <span className="cart-field-error" id="cart-shippingCity-error" />
      </label>
      <label className="cart-field" htmlFor="cart-shippingPostcode">
        <span>PIN / postal code</span>
        <input
          id="cart-shippingPostcode"
          name="shippingPostcode"
          form="cart-contact-form"
          autoComplete="shipping postal-code"
          maxLength={12}
          required
          aria-describedby="cart-shippingPostcode-error"
        />
        <span className="cart-field-error" id="cart-shippingPostcode-error" />
      </label>
    </fieldset>
  );
}
