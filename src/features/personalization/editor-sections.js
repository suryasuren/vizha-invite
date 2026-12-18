// Classify the editable layer label only. The template ID still owns its value.
export function editorSection(label, link = false) {
  if (
    link ||
    /\b(venue|address|location|locality|city|street|maps?|hall)\b/i.test(label)
  )
    return "Venue";
  if (/\b(monogram|initials?|burgundy relief|live gold letter)\b/i.test(label))
    return "Monogram";
  if (/\b(dates?|day|weekday|month|year|time)\b/i.test(label))
    return "Date and time";
  if (/\b(names?|groom|bride|father|mother|parents?|family|age)\b/i.test(label))
    return "Names";
  return "Wording";
}

export function editorLabel(label) {
  return label
    .replace(/^\d+\s*·\s*/, "")
    .replace(/^(Groom|Bride)\s*—.*$/i, "$1 name")
    .replace(/\s*·\s*(original dark colour|maroon)$/i, "")
    .replace(/\s*[|—]\s*(editable(?: sample)?|sample|single line)$/i, "")
    .replace(/^Engagement day and time$/i, "Day and time")
    .replace(/^([a-z]) · burgundy relief$/i, "$1 · Shadow")
    .replace(/^([a-z]) · live gold letter$/i, "$1 · Gold")
    .replace(/^Reception · weekday and time$/i, "Reception day and time");
}
