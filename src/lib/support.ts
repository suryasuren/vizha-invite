export const support = {
  email: "vizhainvites2026@gmail.com",
  whatsappLabel: "+91 12345 67890",
  whatsappUrl: "https://wa.me/911234567890",
} as const;

// Cloudflare must leave both the mailto and its text intact. Rewriting either
// injects an untrusted decoder and changes the DOM before React hydrates.
// Only these fixed, validated site constants enter the HTML fragments.
const { email, whatsappUrl, whatsappLabel } = support;
if (
  !/^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(email) ||
  !/^https:\/\/wa\.me\/\d+$/.test(whatsappUrl) ||
  !/^\+[\d ]+$/.test(whatsappLabel)
)
  throw Error("Invalid site contact details");

const emailLink = `<!--email_off--><a href="mailto:${email}">${email}</a><!--/email_off-->`;
const phoneLink = `<a href="${whatsappUrl}">${whatsappLabel}</a>`;
const contact = `${emailLink} or message us on WhatsApp at ${phoneLink}`;

export const supportMarkup = {
  footer: {
    __html: `${emailLink}<a href="${whatsappUrl}">WhatsApp ${whatsappLabel}</a>`,
  },
  policy: { __html: `Questions about this policy? Email ${contact}.` },
  refundRequest: {
    __html: `Email ${contact} with your order number. For defects, include clear photos. We will guide you through the next steps.`,
  },
};
