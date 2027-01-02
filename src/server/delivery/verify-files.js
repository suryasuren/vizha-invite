// Run before storing a new message and after reopening any cached retry.
export function verifyDeliveryFiles(format, message, itemId) {
  const files = message.attachments;
  if (format === "video-invitation") {
    const [file] = files;
    if (
      files.length !== 1 ||
      file.content_type !== "video/mp4" ||
      !file.filename.endsWith("-1080p.mp4") ||
      file.content.length < 40 ||
      Buffer.from(file.content.slice(0, 12), "base64").toString(
        "ascii",
        4,
        8,
      ) !== "ftyp"
    )
      throw Error("Invalid prepared video attachment.");
    return;
  }
  if (format !== "digital-e-invitation") throw Error("Unknown delivery type.");
  // An oversized card has a private archive belonging to this exact order item.
  if (!files.length) {
    const path = `/downloads/invitations/${itemId}/`;
    if (!itemId || !message.text.includes(path) || !message.html.includes(path))
      throw Error("Missing e-invitation download.");
    return;
  }
  const pdf = files.at(-1);
  if (
    files.length < 2 ||
    pdf.content_type !== "application/pdf" ||
    !pdf.filename.endsWith(".pdf") ||
    Buffer.from(pdf.content.slice(0, 8), "base64").toString("ascii", 0, 5) !==
      "%PDF-" ||
    files
      .slice(0, -1)
      .some(
        (file) =>
          file.content_type !== "image/jpeg" ||
          !file.filename.endsWith(".jpg") ||
          !file.content.startsWith("/9j/"),
      )
  )
    throw Error("Expected JPEG pages and one PDF.");
}
