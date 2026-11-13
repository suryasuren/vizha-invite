import test from "node:test";
import assert from "node:assert/strict";
import {
  quote,
  findCoupon,
  validateContact,
  deliveryFor,
  validateCheckout,
} from "../../src/features/cart/checkout.js";

test("18% exclusive GST uses paise, including subtotal-level rounding", () => {
  assert.deepEqual(quote([249]), {
    subtotal: 24900,
    discount: 0,
    tax: 4482,
    total: 29382,
  });
  assert.deepEqual(quote([249, 249]), {
    subtotal: 49800,
    discount: 0,
    tax: 8964,
    total: 58764,
  });
  assert.deepEqual(quote([]), { subtotal: 0, discount: 0, tax: 0, total: 0 });
  assert.equal(quote([0.01, 0.02]).tax, 1);
  assert.throws(() => quote([NaN]), /price is unavailable/);
});

test("digital, printed, mixed and unknown catalogue formats have distinct delivery handling", () => {
  const digital = { format: "digital", price: 249 };
  const printed = { format: "printed", price: 500 };
  assert.deepEqual(deliveryFor([digital]), {
    hasDigital: true,
    requiresShipping: false,
    unknown: false,
  });
  assert.deepEqual(deliveryFor([printed]), {
    hasDigital: false,
    requiresShipping: true,
    unknown: false,
  });
  assert.deepEqual(deliveryFor([digital, printed]), {
    hasDigital: true,
    requiresShipping: true,
    unknown: false,
  });
  assert.equal(deliveryFor([undefined]).unknown, true);
  assert.equal(deliveryFor([{ format: "unrecognised" }]).unknown, true);
  assert.equal(quote([digital.price]).total, 29382);
});

const guest = {
  name: "Ananya",
  email: "guest@example.com",
  phone: "9876543210",
  country: "IN",
  state: "Tamil Nadu",
};
const regionContext = { states: ["Tamil Nadu", "Kerala"] };

test("country/state and consent are validated without requiring an address for digital delivery", () => {
  const result = validateCheckout(guest, regionContext);
  assert.deepEqual(result.errors, {});
  assert.equal(result.details.shipping, null);
  assert.equal(result.details.invoice, null);
  assert.equal(result.details.whatsappUpdates, false);
  assert.ok(
    validateCheckout({ ...guest, country: "INVALID" }, regionContext).errors
      .country,
  );
  assert.ok(
    validateCheckout({ ...guest, state: "" }, regionContext).errors.state,
  );
  assert.ok(
    validateCheckout({ ...guest, state: "invented" }, regionContext).errors
      .state,
  );
  const overseas = validateCheckout(
    {
      ...guest,
      country: "GB",
      state: "old Indian state",
      region: "London",
      whatsappUpdates: true,
    },
    regionContext,
  );
  assert.deepEqual(overseas.errors, {});
  assert.equal(overseas.details.state, "London");
  assert.equal(overseas.details.whatsappUpdates, true);
});

test("GST invoice fields are required only on opt-in; unchecked details do not enter the review", () => {
  assert.deepEqual(
    validateCheckout({ ...guest, gstin: "bad" }, regionContext).errors,
    {},
  );
  assert.deepEqual(
    Object.keys(
      validateCheckout({ ...guest, invoiceRequested: true }, regionContext)
        .errors,
    ),
    ["company", "gstin", "billingAddress"],
  );
  const values = {
    ...guest,
    invoiceRequested: true,
    company: " Example studio ",
    gstin: "33abcde1234f1z5",
    billingAddress: " 12 Sample Road, Chennai ",
  };
  const result = validateCheckout(values, regionContext);
  assert.deepEqual(result.errors, {});
  assert.equal(result.details.invoice.gstin, "33ABCDE1234F1Z5");
  assert.equal(result.details.invoice.company, "Example studio");
  assert.equal(
    validateCheckout({ ...values, invoiceRequested: false }, regionContext)
      .details.invoice,
    null,
  );
});

test("printed and mixed carts require a delivery address and PIN, with international postal support", () => {
  const context = { ...regionContext, requiresShipping: true };
  assert.deepEqual(Object.keys(validateCheckout(guest, context).errors), [
    "shippingAddress",
    "shippingCity",
    "shippingPostcode",
  ]);
  const values = {
    ...guest,
    shippingAddress: "12 Sample Road",
    shippingCity: "Chennai",
    shippingPostcode: "600001",
  };
  assert.deepEqual(validateCheckout(values, context).errors, {});
  assert.ok(
    validateCheckout({ ...values, shippingPostcode: "123" }, context).errors
      .shippingPostcode,
  );
  assert.deepEqual(
    validateCheckout(
      {
        ...values,
        country: "GB",
        region: "London",
        shippingPostcode: "SW1A 1AA",
      },
      context,
    ).errors,
    {},
  );
  assert.equal(validateCheckout(values, regionContext).details.shipping, null);
});
test("only configured coupons apply, before GST", () => {
  assert.throws(() => findCoupon(""), /Enter a coupon/);
  assert.throws(() => findCoupon("WELCOME"), /isn’t available/);
  const config = { gstPercent: 18, coupons: [{ code: "TEST", percent: 10 }] };
  const coupon = findCoupon(" test ", config);
  assert.deepEqual(quote([249], coupon, config), {
    subtotal: 24900,
    discount: 2490,
    tax: 4034,
    total: 26444,
  });
});
test("guest validation supports Unicode names and Indian/international mobile numbers", () => {
  const valid = {
    name: " அனன்யா ",
    email: "guest@example.com",
    phone: "98765 43210",
  };
  assert.deepEqual(validateContact(valid), {
    errors: {},
    contact: { name: "அனன்யா", email: valid.email, phone: "+919876543210" },
  });
  assert.deepEqual(
    validateContact({ ...valid, phone: "+44 7700 900123" }).errors,
    {},
  );
  assert.deepEqual(
    Object.keys(
      validateContact({ name: " ", email: "guest@", phone: "123" }).errors,
    ),
    ["name", "email", "phone"],
  );
  assert.ok(validateContact({ ...valid, phone: "+911234567890" }).errors.phone);
});
