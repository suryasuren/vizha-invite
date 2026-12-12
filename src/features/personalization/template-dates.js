export const MONTHS = {
  ta: [
    "ஜனவரி",
    "பிப்ரவரி",
    "மார்ச்",
    "ஏப்ரல்",
    "மே",
    "ஜூன்",
    "ஜூலை",
    "ஆகஸ்ட்",
    "செப்டம்பர்",
    "அக்டோபர்",
    "நவம்பர்",
    "டிசம்பர்",
  ],
  te: [
    "జనవరి",
    "ఫిబ్రవరి",
    "మార్చి",
    "ఏప్రిల్",
    "మే",
    "జూన్",
    "జూలై",
    "ఆగస్టు",
    "సెప్టెంబర్",
    "అక్టోబర్",
    "నవంబర్",
    "డిసెంబర్",
  ],
  kn: [
    "ಜನವರಿ",
    "ಫೆಬ್ರವರಿ",
    "ಮಾರ್ಚ್",
    "ಏಪ್ರಿಲ್",
    "ಮೇ",
    "ಜೂನ್",
    "ಜುಲೈ",
    "ಆಗಸ್ಟ್",
    "ಸೆಪ್ಟೆಂಬರ್",
    "ಅಕ್ಟೋಬರ್",
    "ನವೆಂಬರ್",
    "ಡಿಸೆಂಬರ್",
  ],
  ml: [
    "ജനുവരി",
    "ഫെബ്രുവരി",
    "മാർച്ച്",
    "ഏപ്രിൽ",
    "മേയ്",
    "ജൂൺ",
    "ജൂലൈ",
    "ഓഗസ്റ്റ്",
    "സെപ്റ്റംബർ",
    "ഒക്ടോബർ",
    "നവംബർ",
    "ഡിസംബർ",
  ],
  hi: [
    "जनवरी",
    "फ़रवरी",
    "मार्च",
    "अप्रैल",
    "मई",
    "जून",
    "जुलाई",
    "अगस्त",
    "सितंबर",
    "अक्टूबर",
    "नवंबर",
    "दिसंबर",
  ],
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
};
export const WEEKDAYS = {
  ta: [
    "ஞாயிற்றுக்கிழமை",
    "திங்கட்கிழமை",
    "செவ்வாய்க்கிழமை",
    "புதன்கிழமை",
    "வியாழக்கிழமை",
    "வெள்ளிக்கிழமை",
    "சனிக்கிழமை",
  ],
  te: ["ఆదివారం", "సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం"],
  kn: ["ಭಾನುವಾರ", "ಸೋಮವಾರ", "ಮಂಗಳವಾರ", "ಬುಧವಾರ", "ಗುರುವಾರ", "ಶುಕ್ರವಾರ", "ಶನಿವಾರ"],
  ml: [
    "ഞായറാഴ്ച",
    "തിങ്കളാഴ്ച",
    "ചൊവ്വാഴ്ച",
    "ബുധനാഴ്ച",
    "വ്യാഴാഴ്ച",
    "വെള്ളിയാഴ്ച",
    "ശനിയാഴ്ച",
  ],
  hi: ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"],
  en: [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ],
};
export const WEEKDAY_VARIANTS = {
  ta: [...WEEKDAYS.ta, "திங்கள்கிழமை", "செவ்வாய்கிழமை", "வியாழன்கிழமை"],
  te: WEEKDAYS.te,
  kn: WEEKDAYS.kn,
  ml: WEEKDAYS.ml,
  hi: [...WEEKDAYS.hi, "बृहस्पतिवार"],
  en: WEEKDAYS.en,
};
const RECEPTION = /reception|வரவேற்பு|स्वागत|విందు|ಆರತಕ್ಷತೆ|സൽക്കാരം/i;
const DAY_LABEL = /day|date|numeral|நாள்/i;

const pad = (value, padded) =>
  padded ? String(value).padStart(2, "0") : String(value);
const valid = (y, m, d) => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
};
const same = (a, b) => a && b && a.y === b.y && a.m === b.m && a.d === b.d;
export const isoDate = (date) =>
  date ? `${date.y}-${pad(date.m, true)}-${pad(date.d, true)}` : "";
export function parseIsoDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!match) return null;
  const [y, m, d] = match.slice(1).map(Number);
  return valid(y, m, d) ? { y, m, d } : null;
}
const days = (date) => Date.UTC(date.y, date.m - 1, date.d) / 86400000;
const shifted = (date, delta) => {
  const moved = new Date((days(date) + delta) * 86400000);
  return {
    y: moved.getUTCFullYear(),
    m: moved.getUTCMonth() + 1,
    d: moved.getUTCDate(),
  };
};
const weekday = (date) =>
  new Date(Date.UTC(date.y, date.m - 1, date.d)).getUTCDay();

export function supportsTemplateDates(language) {
  return Boolean(MONTHS[language]);
}

function tokens(text, language) {
  const months = MONTHS[language];
  if (!months || typeof text !== "string") return [];
  const flags = language === "en" ? "gi" : "g";
  const monthIndex = (name) =>
    months.findIndex((month) => month.toLowerCase() === name.toLowerCase()) + 1;
  const found = [];
  const overlaps = (start, end) =>
    found.some((token) => start < token.end && end > token.start);
  const names = months.join("|");
  for (const match of text.matchAll(
    new RegExp(
      `(?<!\\d)(\\d{1,2})(\\s+)(${names})(\\s+)(\\d{4})(?!\\d)`,
      flags,
    ),
  )) {
    const [d, m, y] = [
      Number(match[1]),
      monthIndex(match[3]),
      Number(match[5]),
    ];
    if (!valid(y, m, d)) continue;
    found.push({
      kind: "named",
      start: match.index,
      end: match.index + match[0].length,
      date: { y, m, d },
      dayPad: match[1].startsWith("0"),
      gaps: [match[2], match[4]],
    });
  }
  for (const match of text.matchAll(
    /(?<!\d)(\d{1,2})(\s*[./·-]\s*)(\d{1,2})\2(\d{4})(?!\d)/g,
  )) {
    const [d, m, y] = [Number(match[1]), Number(match[3]), Number(match[4])];
    const end = match.index + match[0].length;
    if (!valid(y, m, d) || overlaps(match.index, end)) continue;
    found.push({
      kind: "numeric",
      start: match.index,
      end,
      date: { y, m, d },
      dayPad: match[1].length === 2,
      monthPad: match[3].length === 2,
      separator: match[2],
    });
  }
  for (const match of text.matchAll(
    new RegExp(`(${names})(\\s+)(\\d{4})(?!\\d)`, flags),
  )) {
    const end = match.index + match[0].length;
    if (overlaps(match.index, end)) continue;
    found.push({
      kind: "month-year",
      start: match.index,
      end,
      date: { y: Number(match[3]), m: monthIndex(match[1]), d: 1 },
      gap: match[2],
    });
  }
  return found.sort((a, b) => a.start - b.start);
}

function format(token, date, language) {
  const month = MONTHS[language][date.m - 1];
  if (token.kind === "named")
    return `${pad(date.d, token.dayPad)}${token.gaps[0]}${month}${token.gaps[1]}${date.y}`;
  if (token.kind === "numeric")
    return [
      pad(date.d, token.dayPad),
      pad(date.m, token.monthPad),
      date.y,
    ].join(token.separator);
  return `${month}${token.gap}${date.y}`;
}

const full = (token) => token.kind !== "month-year";
const dayOnly = (layer) =>
  /^\s*\d{1,2}\s*$/.test(layer.text) &&
  Number(layer.text) >= 1 &&
  Number(layer.text) <= 31 &&
  DAY_LABEL.test(layer.label || "");

/**
 * Reads the dates written into an imported template's text layers.
 * @param {{ id: string, label?: string, text: string }[]} layers
 * @param {string} language
 */
export function templateDateModel(layers, language) {
  if (!supportsTemplateDates(language)) return null;
  const scanned = layers.map((layer) => ({
    ...layer,
    tokens: tokens(layer.text, language),
  }));
  const reception = scanned.some(
    (layer) => RECEPTION.test(layer.label || "") && layer.tokens.length,
  );
  const groupOf = (layer) =>
    reception && RECEPTION.test(layer.label || "") ? "reception" : "main";
  const groups = {};
  for (const name of reception ? ["main", "reception"] : ["main"]) {
    const members = scanned.filter((layer) => groupOf(layer) === name);
    const single = members.find(
      (layer) => layer.tokens.length === 1 && full(layer.tokens[0]),
    );
    const day = members.find(dayOnly);
    const monthYear = members.find((layer) =>
      layer.tokens.some((token) => token.kind === "month-year"),
    );
    let date = single?.tokens[0].date || null;
    if (!date && day && monthYear) {
      const { y, m } = monthYear.tokens.find(
        (token) => token.kind === "month-year",
      ).date;
      if (valid(y, m, Number(day.text))) date = { y, m, d: Number(day.text) };
    }
    date ||= members.flatMap((layer) => layer.tokens).find(full)?.date || null;
    groups[name] = { date, split: Boolean(day && monthYear) };
  }
  const pickers = new Map();
  for (const layer of scanned) {
    const group = groupOf(layer);
    const text = layer.text.trim();
    const pure =
      layer.tokens.length === 1 &&
      full(layer.tokens[0]) &&
      text === layer.text.slice(layer.tokens[0].start, layer.tokens[0].end);
    if (pure || (groups[group].split && dayOnly(layer)))
      pickers.set(layer.id, group);
    else if (
      groups[group].split &&
      layer.tokens.length === 1 &&
      layer.tokens[0].kind === "month-year" &&
      text === layer.text.slice(layer.tokens[0].start, layer.tokens[0].end)
    )
      pickers.set(layer.id, `${group}:hidden`);
  }
  return { groups, pickers, groupOf, scanned };
}

/**
 * Where the quick editor should show calendars on one page: a calendar in
 * place of each date-only field, and one above the first field that mixes an
 * event's date with other wording when that page has no date-only field.
 * @param {ReturnType<typeof templateDateModel>} model
 * @param {string[]} pageLayerIds
 */
export function templateDatePlacements(model, pageLayerIds) {
  const placements = new Map();
  if (!model) return placements;
  const onPage = new Set(pageLayerIds);
  const covered = new Set();
  for (const id of pageLayerIds) {
    const group = model.pickers.get(id);
    if (!group) continue;
    placements.set(id, {
      mode: group.endsWith(":hidden") ? "hidden" : "replace",
      group: group.split(":")[0],
    });
    covered.add(group.split(":")[0]);
  }
  for (const layer of model.scanned) {
    if (!onPage.has(layer.id) || placements.has(layer.id)) continue;
    const group = model.groupOf(layer);
    if (covered.has(group) || !model.groups[group]?.date) continue;
    const dated = layer.tokens.some(
      (token) =>
        token.kind !== "month-year" &&
        same(token.date, model.groups[group].date),
    );
    if (!dated) continue;
    placements.set(layer.id, { mode: "before", group });
    covered.add(group);
  }
  return placements;
}

/**
 * Rewrites every date of one event (main or reception) to a new date,
 * keeping each layer's own date format and its non-date wording. Nearby
 * dates of the same event (a two-day range, the eve) move by the same
 * number of days, so a range keeps its length.
 */
export function applyTemplateDate(layers, language, group, value) {
  const next = parseIsoDate(value);
  const model = templateDateModel(layers, language);
  if (!next || !model?.groups[group]) return {};
  const previous = model.groups[group].date;
  const delta = previous ? days(next) - days(previous) : 0;
  const changes = {};
  const day = WEEKDAYS[language][weekday(next)];
  const weekdayPattern = new RegExp(
    `(${[...WEEKDAY_VARIANTS[language]].sort((a, b) => b.length - a.length).join("|")})`,
    language === "en" ? "gi" : "g",
  );
  for (const layer of model.scanned) {
    const inGroup = model.groupOf(layer) === group;
    const picked = model.pickers.get(layer.id)?.startsWith(group);
    let text = "";
    let cursor = 0;
    for (const token of layer.tokens) {
      let date = null;
      if (full(token)) {
        if (same(token.date, previous) || (inGroup && picked)) date = next;
        else if (
          inGroup &&
          previous &&
          Math.abs(days(token.date) - days(previous)) <= 7
        )
          date = shifted(token.date, delta);
      } else if (
        inGroup &&
        (!previous ||
          (token.date.y === previous.y && token.date.m === previous.m))
      )
        date = next;
      text += layer.text.slice(cursor, token.start);
      text += date
        ? format(token, date, language)
        : layer.text.slice(token.start, token.end);
      cursor = token.end;
    }
    text += layer.text.slice(cursor);
    if (inGroup && dayOnly(layer) && model.groups[group].split)
      text = text.replace(
        /\d{1,2}/,
        pad(next.d, layer.text.trim().startsWith("0")),
      );
    if (inGroup) text = text.replace(weekdayPattern, day);
    if (text !== layer.text) changes[layer.id] = text;
  }
  return changes;
}
