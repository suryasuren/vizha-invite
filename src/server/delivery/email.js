// Transactional email: inline styles and tables also work without web fonts or JS.
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export function httpsURL(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Delivery links must use HTTPS.");
  return url.href;
}

export function invitationEmail({
  customerName,
  orderNumber,
  invitationName,
  pages,
  siteURL,
  downloadURL,
  downloadExpiresAt,
  attached = true,
}) {
  const site = httpsURL(siteURL);
  const download = downloadURL ? httpsURL(downloadURL) : null;
  if (!pages.length || (!attached && !download))
    throw new Error("An invitation email needs its images or a download link.");
  const subject =
    `Your e-invitation is ready — ${invitationName} — Order #${orderNumber}`.replace(
      /[\r\n]/g,
      " ",
    );
  const summary = `${pages.length} ${pages.length === 1 ? "page" : "pages"} · High-resolution PNG`;
  const expiry = downloadExpiresAt ? new Date(downloadExpiresAt) : null;
  if (expiry && !Number.isFinite(expiry.getTime()))
    throw new Error("Invalid download availability date.");
  const availability = expiry
    ? ` Sign in with the account used for your purchase. Save the ZIP before ${expiry.toISOString().slice(0, 10)} (UTC); it contains all original PNG pages. Contact us through Help if you need assistance after that date.`
    : "";
  const guidance = attached
    ? "All pages are attached to this email. Save the original PNG files to your phone or computer, then share them with your loved ones."
    : "Your invitation images are ready to download. Open the link below to save every page in its original quality." +
      availability;
  const text = `Vizha Invites\n\nYour e-invitation is ready\n\nHi ${customerName},\nThank you for your order. Your personalized ${invitationName} invitation is ready.\n\nOrder #${orderNumber}\n${summary}\n\n${guidance}\n${pages.map((p, i) => `Page ${i + 1}: ${p.filename} (${p.width} × ${p.height} px)`).join("\n")}\n${download ? `\nDownload your invitation: ${download}\n` : ""}\nOrdered more than one invitation? Each design arrives in a separate email.\n\nNeed help? ${new URL("/help/", site).href}\nVizha Invites — Made for your celebration.`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f6efeb;color:#30262a;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">Your personalized invitation is ready. ${esc(summary)}. Every page, ready to share.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efeb"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px">
<tr><td align="center" style="padding:0 0 24px"><a href="${esc(site)}" style="font-size:23px;font-weight:700;color:#681f35;text-decoration:none;letter-spacing:-.6px">Vizha Invites</a></td></tr>
<tr><td style="background:#ffffff;border:1px solid #eaded8;border-radius:18px;overflow:hidden">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="padding:32px 28px 16px"><p style="margin:0 0 12px;color:#865b46;font-size:11px;letter-spacing:1.8px;font-weight:700">MADE FOR YOUR CELEBRATION</p><h1 style="margin:0;font-size:28px;line-height:1.2;letter-spacing:-.7px;color:#442330">Your e-invitation is ready</h1></td></tr>
<tr><td style="padding:0 28px 22px;font-size:15px;line-height:1.7"><p style="margin:0 0 8px">Hi ${esc(customerName)},</p><p style="margin:0">Thank you for your order. Your personalized <strong>${esc(invitationName)}</strong> invitation is ready to share.</p></td></tr>
<tr><td style="padding:0 28px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf7f4;border:1px solid #eee2da;border-radius:12px"><tr><td style="padding:18px;font-size:13px;line-height:1.7"><strong style="color:#681f35">Order #${esc(orderNumber)}</strong><br>${esc(summary)}</td></tr>${pages.map((p, i) => `<tr><td style="padding:10px 18px;border-top:1px solid #eee2da;font-size:13px;line-height:1.6"><strong>Page ${i + 1}</strong><span style="color:#74636a"> &nbsp; ${p.width} × ${p.height} px · PNG</span></td></tr>`).join("")}</table></td></tr>
${download ? `<tr><td style="padding:0 28px 24px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#681f35" style="border-radius:24px"><a href="${esc(download)}" style="display:inline-block;padding:15px 24px;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none">Download your invitation &nbsp; →</a></td></tr></table></td></tr>` : ""}
<tr><td style="padding:0 28px 28px;font-size:13px;line-height:1.7;color:#69575f"><p style="margin:0 0 12px">${esc(guidance)}</p><p style="margin:0">Ordered more than one invitation? Each design arrives in a separate email.</p></td></tr>
<tr><td style="background:#fbf7f4;border-top:1px solid #eee2da;padding:22px 28px;border-radius:0 0 18px 18px;font-size:12px;line-height:1.8"><a href="${esc(site)}" style="color:#681f35;text-decoration:none;font-weight:700">Home</a> &nbsp; · &nbsp; <a href="${esc(new URL("/e-invitations/", site).href)}" style="color:#681f35;text-decoration:none;font-weight:700">Invitations</a> &nbsp; · &nbsp; <a href="${esc(new URL("/help/", site).href)}" style="color:#681f35;text-decoration:none;font-weight:700">Need help?</a><p style="margin:10px 0 0;color:#74636a">You’re receiving this email because you ordered an invitation from Vizha Invites.</p></td></tr>
</table></td></tr><tr><td align="center" style="padding:20px 12px 0;color:#806f76;font-size:11px;line-height:1.8">Vizha Invites · Made for your celebration</td></tr></table></td></tr></table></body></html>`;
  return { subject, html, text };
}
