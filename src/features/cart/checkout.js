// Shared display/pricing policy. The payment server independently resolves every
// product from its catalogue and calculates the amount; never charge a client quote.
import { checkoutCountries } from "./checkout-options.js";

export const checkoutConfig = Object.freeze({ gstPercent: 18, coupons: [] });

// Fulfilment comes from catalogue products, never from editable cart storage.
export function deliveryFor(products) {
  return {
    hasDigital: products.some((product) => product?.format === "digital"),
    requiresShipping: products.some((product) => product?.format === "printed"),
    unknown: products.some(
      (product) => !["digital", "printed"].includes(product?.format),
    ),
  };
}

export const checkoutTextFields = [
  "name",
  "email",
  "phone",
  "country",
  "state",
  "region",
  "company",
  "gstin",
  "billingAddress",
  "shippingAddress",
  "shippingCity",
  "shippingPostcode",
];

export function validateCheckout(
  values,
  { states = [], requiresShipping = false } = {},
) {
  const { errors, contact } = validateContact(values);
  const clean = (key) => String(values[key] || "").trim();
  const country = clean("country");
  const state = country === "IN" ? clean("state") : clean("region");
  if (!checkoutCountries.some((entry) => entry.code === country))
    errors.country = "Choose your country.";
  if (country === "IN" && !states.includes(state))
    errors.state = "Choose your state or union territory.";
  if (country !== "IN" && state.length > 100)
    errors.region = "Keep the state or region under 100 characters.";
  const details = {
    ...contact,
    country,
    state,
    whatsappUpdates: values.whatsappUpdates === true,
    invoice: null,
    shipping: null,
  };
  if (values.invoiceRequested === true) {
    const company = clean("company");
    const gstin = clean("gstin").toUpperCase();
    const billingAddress = clean("billingAddress");
    if (!company || company.length > 160)
      errors.company = "Enter your business name.";
    // Format validation only. Registration must be verified by the future checkout service.
    if (!/^[0-9A-Z]{15}$/.test(gstin))
      errors.gstin = "Enter the 15-character GSTIN.";
    if (!billingAddress || billingAddress.length > 500)
      errors.billingAddress = "Enter your billing address.";
    details.invoice = { company, gstin, billingAddress };
  }
  if (requiresShipping) {
    const address = clean("shippingAddress");
    const city = clean("shippingCity");
    const postcode = clean("shippingPostcode");
    if (!address || address.length > 500)
      errors.shippingAddress =
        "Enter the delivery address for your printed cards.";
    if (!city || city.length > 100)
      errors.shippingCity = "Enter your town or city.";
    if (
      country === "IN"
        ? !/^[1-9]\d{5}$/.test(postcode)
        : !/^[A-Za-z0-9][A-Za-z0-9 -]{1,11}$/.test(postcode)
    )
      errors.shippingPostcode =
        country === "IN"
          ? "Enter a valid six-digit PIN code."
          : "Enter your postal code.";
    details.shipping = { address, city, postcode, country, state };
  }
  return { errors, details };
}

export function quote(prices, coupon = null, config = checkoutConfig) {
  if (prices.some((price) => !Number.isFinite(price) || price < 0))
    throw Error("An invitation price is unavailable. Please try again later.");
  const subtotal = prices.reduce(
    (sum, price) => sum + Math.round(price * 100),
    0,
  );
  const discount = coupon
    ? Math.min(subtotal, Math.round((subtotal * coupon.percent) / 100))
    : 0;
  const taxable = subtotal - discount;
  const tax = Math.round((taxable * config.gstPercent) / 100);
  return { subtotal, discount, tax, total: taxable + tax };
}

export function findCoupon(code, config = checkoutConfig) {
  const normalized = code.trim().toUpperCase();
  if (!normalized) throw Error("Enter a coupon code first.");
  const coupon = config.coupons.find((entry) => entry.code === normalized);
  if (
    !coupon ||
    !Number.isFinite(coupon.percent) ||
    coupon.percent <= 0 ||
    coupon.percent > 100
  )
    throw Error("This coupon isn’t available. Check the code and try again.");
  return coupon;
}

export function validateContact(values) {
  const name = String(values.name || "").trim();
  const email = String(values.email || "").trim();
  const raw = String(values.phone || "").trim();
  const phone = raw.replace(/[\s().-]/g, "");
  const errors = {};
  if (!name || name.length > 120) errors.name = "Enter your full name.";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    errors.email = "Enter a valid email address.";
  if (!(
    /^[6-9]\d{9}$/.test(phone) ||
    /^\+91[6-9]\d{9}$/.test(phone) ||
    /^\+(?!91)[1-9]\d{7,14}$/.test(phone)
  ))
    errors.phone =
      "Enter a valid mobile number, with a country code outside India.";
  return {
    errors,
    contact: {
      name,
      email,
      phone: /^[6-9]\d{9}$/.test(phone) ? `+91${phone}` : phone,
    },
  };
}
