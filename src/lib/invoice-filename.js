// Leave room for both names, the invoice number and the extension within
// a 255-byte filename, without splitting a letter from its vowel marks.
function filenamePart(value) {
  if (typeof value !== "string") return "";
  const clean = value
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}&'’_-]+/gu, " ")
    .trim();
  const segments = new Intl.Segmenter();
  const encoder = new TextEncoder();
  let part = "";
  let remaining = 84;
  for (const { segment } of segments.segment(clean)) {
    remaining -= encoder.encode(segment).length;
    if (remaining < 0) break;
    part += segment;
  }
  return /[\p{L}\p{N}]/u.test(part) ? part.trimEnd() : "";
}

function coupleName({ nameFields, people }) {
  if (Array.isArray(people) && people.length === 2) {
    const pair = people.map(filenamePart);
    return pair.every(Boolean) ? pair.join(" & ") : "";
  }
  const names = {};
  for (const { label, text } of nameFields ?? []) {
    const role = label
      .trim()
      .replace(/^\d+\s*·\s*/, "")
      .match(/^(groom|bride)(?:['’]s)?(?:\s+name)?(?:$|\s*[|—·])/i)?.[1];
    if (role) names[role.toLowerCase()] ||= filenamePart(text);
  }
  return names.groom && names.bride ? `${names.groom} & ${names.bride}` : "";
}

export function invoiceDisposition(items, number) {
  const couple = items.map(coupleName).find(Boolean);
  const title =
    couple || filenamePart(items[0]?.name) || filenamePart(items[0]?.code);
  const suffix = `Vizha Invoice - ${number}.pdf`;
  const filename = title ? `${title} - ${suffix}` : suffix;
  if (/^[\x20-\x7e]+$/.test(filename))
    return `attachment; filename="${filename}"`;
  const encoded = encodeURIComponent(filename).replaceAll("'", "%27");
  return `attachment; filename="${suffix}"; filename*=UTF-8''${encoded}`;
}

export function invoiceFilenameFromDisposition(header) {
  const valid =
    /^[\p{L}\p{M}\p{N} &'’_-]+INV-(?:[A-Z0-9]{5}-){4}[A-Z0-9]{5}\.pdf$/u;
  const encoded = header?.match(/;\s*filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encoded) {
    try {
      const filename = decodeURIComponent(encoded);
      if (valid.test(filename)) return filename;
    } catch {
      // Fall back to the quoted filename if the UTF-8 value was malformed.
    }
  }
  const fallback = header?.match(/;\s*filename="([^"]+)"/i)?.[1];
  return fallback && valid.test(fallback) ? fallback : null;
}
