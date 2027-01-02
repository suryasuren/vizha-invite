const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const oneLine = (s) =>
  String(s)
    .replace(/[\r\n]+/g, " ")
    .trim();

function httpsURL(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Delivery links must use HTTPS.");
  return url.href;
}

const table = 'role="presentation" border="0" cellpadding="0" cellspacing="0"';

function fileRow({ format, label, detail }) {
  return `<tr>
<th scope="row" width="62" align="left" style="padding:13px 0;border-top:1px solid #e6e6e8;color:#252429;font-size:14px;line-height:21px;font-weight:bold">${esc(format)}</th>
<td style="padding:13px 0;border-top:1px solid #e6e6e8;font-size:14px;line-height:21px;color:#39383f">${esc(label)}</td>
<td width="72" align="right" style="padding:13px 0;border-top:1px solid #e6e6e8;font-size:14px;line-height:21px;color:#60616a">${esc(detail)}</td>
</tr>`;
}

function deliveryEmail({
  customerName,
  orderNumber,
  invitationName,
  siteURL,
  kind,
  attached = true,
  summary,
  rows,
  files,
  download,
  availability,
}) {
  const site = httpsURL(siteURL);
  const logo = new URL(
    "/_next/image/?url=%2Fassets%2Fvizha-p7-emblem.png&w=96&q=75",
    site,
  ).href;
  const help = new URL("/help/", site).href;
  const orders = new URL("/account/#orders", site).href;
  const name = oneLine(customerName).slice(0, 120);
  const design = oneLine(invitationName);
  const ref = oneLine(orderNumber);
  const title = `Your ${kind} is ready`;
  const subject = `${title} — ${design}`;
  const intro = attached ? "We’ve attached" : "Download";
  const guidance = !attached
    ? "as a ZIP file containing the images and PDF."
    : kind === "e-invitation"
      ? "for you to share or print."
      : "as a Full HD video to share with your guests.";
  const action = "Download your invitation";
  const caption = !attached
    ? "Inside the ZIP file"
    : files.length === 1
      ? "Attached file"
      : "Attached files";
  const text = [
    "Vizha Invites",
    title,
    `Hi ${name},\n\n${intro} ${design} ${guidance}`,
    summary,
    [caption, ...files].join("\n"),
    download && action + "\n" + download,
    availability &&
      `Sign in with the account you used to order. Save the ZIP file by ${availability}.`,
    "Order #" + ref,
    "View orders\n" + orders,
    "Need help?\n" + help,
  ]
    .filter(Boolean)
    .join("\n\n");

  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>${esc(subject)}</title>
<style>
@media only screen and (max-width:520px) {
 .body-cell {padding:24px 20px!important}
 .title {font-size:23px!important;line-height:30px!important}
 .order {font-size:12px!important}
}
@media only screen and (max-width:355px) {
 .title {font-size:21px!important;line-height:27px!important}
}
</style></head>
<body style="margin:0;padding:0;background:#fff;color:#242329;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(caption)} · ${esc(summary)} · Order #${esc(ref)}</div>
<table ${table} width="100%" bgcolor="#ffffff"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table ${table} width="100%" style="width:100%;max-width:600px;table-layout:fixed">
<tr><td class="body-cell" align="left" style="padding:34px 24px;font-family:Arial,Helvetica,sans-serif;overflow-wrap:anywhere;word-break:break-word">
<table ${table} width="100%" style="width:100%;table-layout:fixed"><tr>
<td width="36" valign="middle"><img alt="" width="28" height="31" style="display:block;border:0" src="${esc(logo)}"></td>
<td width="115" valign="middle"><a href="${esc(site)}" style="font-size:18px;line-height:24px;font-weight:bold;letter-spacing:-.5px;text-decoration:none;color:#252429">Vizha <span style="color:#781c3a">Invites</span></a></td>
<td class="order" align="right" valign="middle" style="font-size:13px;line-height:19px;color:#676770">Order <span>#${esc(ref)}</span></td>
</tr></table>
<h1 class="title" style="margin:32px 0 18px;font-size:26px;line-height:33px;font-weight:bold;letter-spacing:-.65px;color:#212126;text-wrap:balance">${esc(title).replace("is ready", "is&nbsp;ready")}</h1>
<p style="margin:0 0 8px;font-size:16px;line-height:25px;color:#37373e">Hi ${esc(name)},</p>
<p class="intro" style="margin:0 0 24px;font-size:16px;line-height:25px;color:#37373e">${intro} <strong style="color:#222228">${esc(design)}</strong> ${guidance}</p>
<table width="100%" border="0" cellpadding="0" cellspacing="0" aria-label="${caption}" style="width:100%;table-layout:fixed;border-bottom:1px solid #e6e6e8">${rows.map(fileRow).join("")}</table>
${
  download
    ? `<table ${table} style="margin:22px 0 12px"><tr><td bgcolor="#781c3a" style="border-radius:5px;mso-padding-alt:13px 20px"><a href="${esc(download)}" style="display:inline-block;padding:13px 20px;color:#fff;text-decoration:none;font-size:15px;line-height:20px;font-weight:bold">${action}</a></td></tr></table>
${availability ? `<p style="margin:0;color:#60616a;font-size:14px;line-height:21px">Sign in with the account you used to order.<br>Save the ZIP file by <span style="white-space:nowrap">${esc(availability)}</span>.</p>` : ""}`
    : ""
}
<p style="margin:23px 0 0;font-size:14px;line-height:22px"><a href="${esc(orders)}" style="color:#781c3a;text-decoration:underline">View orders</a>&nbsp; &nbsp; &nbsp;<a href="${esc(help)}" style="color:#781c3a;text-decoration:underline">Get help</a></p>
</td></tr></table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return { subject, html, text };
}

export function invitationEmail({
  customerName,
  orderNumber,
  invitationName,
  pages,
  pdfFilename = "invitation.pdf",
  siteURL,
  downloadURL,
  downloadExpiresAt,
  attached = true,
}) {
  const download = downloadURL ? httpsURL(downloadURL) : null;
  if (!pages.length || (!attached && !download))
    throw new Error("An invitation email needs its images or a download link.");
  const expiry = downloadExpiresAt ? new Date(downloadExpiresAt) : null;
  if (expiry && !Number.isFinite(expiry.getTime()))
    throw new Error("Invalid download availability date.");
  const count = pages.length;
  const pageCount = `${count} ${count === 1 ? "page" : "pages"}`;
  return deliveryEmail({
    customerName,
    orderNumber,
    invitationName,
    siteURL,
    kind: "e-invitation",
    attached,
    summary: `${pageCount} · JPEG + PDF`,
    rows: [
      {
        format: "JPEG",
        label: count === 1 ? "Image for sharing" : "Images for sharing",
        detail: count === 1 ? "1 file" : `${count} files`,
      },
      { format: "PDF", label: "Printable invitation", detail: pageCount },
    ],
    files: [
      ...pages.map(
        (p, i) => `Page ${i + 1} · ${p.filename} · ${p.width} × ${p.height} px`,
      ),
      `Printable invitation · ${pdfFilename}`,
    ],
    download,
    availability: expiry
      ? `${expiry.toISOString().slice(0, 10)} at ${expiry.toISOString().slice(11, 16)} UTC`
      : "",
  });
}

export function videoInvitationEmail({
  customerName,
  orderNumber,
  invitationName,
  siteURL,
  filename,
  bytes,
}) {
  const size = `${bytes < 100000 ? "Under 0.1" : (bytes / 1000000).toFixed(1)} MB`;
  return deliveryEmail({
    customerName,
    orderNumber,
    invitationName,
    siteURL,
    kind: "video invitation",
    rows: [{ format: "MP4", label: "Full HD 1080p", detail: size }],
    summary: `MP4 · Full HD 1080p · ${size}`,
    files: [filename],
    download: null,
    availability: "",
  });
}
