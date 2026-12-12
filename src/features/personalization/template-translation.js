// Fixed translation rules for invitation template wording.
//
// Translates only what can be translated with certainty: dates, month and
// weekday names, times, digits and approved standard phrases. Anything else
// returns null and is left to transliteration/AI plus human review. A rule
// never guesses: if any part of a line is not understood, the whole line is
// refused.
//
// The phrase tables are drafts until a native speaker of each language has
// reviewed them.
import { MONTHS, WEEKDAYS } from "./template-dates.js";

export const TRANSLATION_LANGUAGES = ["ta", "en", "hi", "kn", "te", "ml"];

const SCRIPT_RANGES = {
  ta: [0x0b80, 0x0bff],
  hi: [0x0900, 0x097f],
  kn: [0x0c80, 0x0cff],
  te: [0x0c00, 0x0c7f],
  ml: [0x0d00, 0x0d7f],
};
const SCRIPT_NAMES = {
  ta: "Tamil",
  hi: "Devanagari",
  kn: "Kannada",
  te: "Telugu",
  ml: "Malayalam",
  en: "Latin",
};
const LATIN = /[A-Za-zÀ-ɏ]/u;
const DANDA = /[।॥]/u;
const JOINERS = /[‌‍]/u;

function scriptOf(character) {
  if (LATIN.test(character)) return "en";
  const code = character.codePointAt(0);
  for (const [language, [start, end]] of Object.entries(SCRIPT_RANGES))
    if (code >= start && code <= end) return language;
  return "other";
}

/**
 * Which scripts a text uses besides the target language's own.
 * Digits, punctuation, joiners and the danda (।॥) are always allowed.
 */
export function scriptReport(text, language) {
  const foreign = new Set();
  for (const character of String(text || "")) {
    if (!/[\p{L}\p{M}]/u.test(character) || JOINERS.test(character)) continue;
    if (DANDA.test(character) && language !== "en") continue;
    const script = scriptOf(character);
    if (script !== language) foreign.add(SCRIPT_NAMES[script] || "Other");
  }
  return { ok: foreign.size === 0, foreign: [...foreign] };
}

// Time-of-day words accepted when reading, first entry used when writing.
const PERIODS = {
  ta: {
    morning: ["காலை", "முற்பகல்"],
    afternoon: ["மதியம்", "பிற்பகல்"],
    evening: ["மாலை"],
    night: ["இரவு"],
  },
  hi: {
    morning: ["सुबह", "प्रातः"],
    afternoon: ["दोपहर"],
    evening: ["सायं", "शाम"],
    night: ["रात"],
  },
  te: {
    morning: ["ఉదయం"],
    afternoon: ["మధ్యాహ్నం"],
    evening: ["సాయంత్రం"],
    night: ["రాత్రి"],
  },
  kn: {
    morning: ["ಬೆಳಿಗ್ಗೆ", "ಬೆಳಗ್ಗೆ"],
    afternoon: ["ಮಧ್ಯಾಹ್ನ"],
    evening: ["ಸಂಜೆ"],
    night: ["ರಾತ್ರಿ"],
  },
  ml: {
    morning: ["രാവിലെ"],
    afternoon: ["ഉച്ചയ്ക്ക്", "ഉച്ചകഴിഞ്ഞ്"],
    evening: ["വൈകുന്നേരം", "വൈകിട്ട്"],
    night: ["രാത്രി"],
  },
};
// Words around a time: o'clock, "from" and "until", per language.
const TIME_WORDS = {
  ta: { unit: ["மணிக்கு", "மணி"], from: ["முதல்"], until: ["வரை"] },
  hi: { unit: ["बजे"], from: ["से"], until: ["तक"] },
  te: { unit: ["గంటలకు", "గంటల", "గంటలు"], from: ["నుండి"], until: ["వరకు"] },
  kn: {
    unit: ["ಗಂಟೆಗೆ", "ಗಂಟೆ"],
    from: ["ಗಂಟೆಯಿಂದ"],
    until: ["ಗಂಟೆಯವರೆಗೆ"],
  },
  ml: { unit: ["മണിക്ക്", "മണി"], from: ["മുതൽ"], until: ["വരെ"] },
  en: { unit: ["o'clock"], from: ["from"], until: ["until", "till"] },
};
const TIME_FORMATS = {
  ta: {
    at: (p, t) => `${p}${t} மணி`,
    from: (p, t) => `${p}${t} மணி முதல்`,
    until: (p, t) => `${p}${t} மணி வரை`,
  },
  hi: {
    at: (p, t) => `${p}${t} बजे`,
    from: (p, t) => `${p}${t} बजे से`,
    until: (p, t) => `${p}${t} बजे तक`,
  },
  te: {
    at: (p, t) => `${p}${t} గంటలకు`,
    from: (p, t) => `${p}${t} గంటల నుండి`,
    until: (p, t) => `${p}${t} గంటల వరకు`,
  },
  kn: {
    at: (p, t) => `${p}${t} ಗಂಟೆಗೆ`,
    from: (p, t) => `${p}${t} ಗಂಟೆಯಿಂದ`,
    until: (p, t) => `${p}${t} ಗಂಟೆಯವರೆಗೆ`,
  },
  ml: {
    at: (p, t) => `${p}${t} മണിക്ക്`,
    from: (p, t) => `${p}${t} മണി മുതൽ`,
    until: (p, t) => `${p}${t} മണി വരെ`,
  },
};
const TIME = /^\d{1,2}(?:[.:]\d{2})?$/;

function hourOf(time) {
  return Number(time.split(/[.:]/)[0]);
}

function parseTime(segment, language) {
  const words = TIME_WORDS[language];
  if (!words) return null;
  const tokens = segment
    .replace(/(\d)([A-Za-z])/g, "$1 $2")
    .replace(/\s*([-–])\s*/g, " $1 ")
    .trim()
    .split(/\s+/);
  let period = null,
    mode = "at",
    unit = false;
  const times = [];
  let dash = "";
  for (const raw of tokens) {
    const token = language === "en" ? raw.toLowerCase() : raw;
    if (TIME.test(token)) {
      times.push(token);
      continue;
    }
    if (token === "-" || token === "–") {
      if (dash || times.length !== 1) return null;
      dash = token;
      continue;
    }
    if (language === "en" && /^(a\.?m\.?|p\.?m\.?)$/.test(token)) {
      if (period) return null;
      period = token.startsWith("a") ? "am" : "pm";
      continue;
    }
    const found = Object.entries(PERIODS[language] || {}).find(([, list]) =>
      list.includes(token),
    );
    if (found) {
      if (period) return null;
      period = found[0];
      continue;
    }
    if (words.from.includes(token)) {
      if (mode !== "at") return null;
      mode = "from";
      unit = true;
      continue;
    }
    if (words.until.includes(token)) {
      if (mode !== "at") return null;
      mode = "until";
      unit = true;
      continue;
    }
    if (words.unit.includes(token)) {
      unit = true;
      continue;
    }
    return null;
  }
  if (!times.length || times.length !== (dash ? 2 : 1)) return null;
  // A bare number is only a time when a time word marks it.
  if (!period && !unit) return null;
  if (period === "am") period = "morning";
  if (period === "pm") {
    const hour = hourOf(times[0]);
    period =
      hour === 12 || hour < 4 ? "afternoon" : hour < 8 ? "evening" : "night";
  }
  return { period, times, mode, dash: dash || "-" };
}

function formatTime({ period, times, mode, dash }, language) {
  const time = times.join(` ${dash} `);
  if (language === "en") {
    if (!period) return null;
    const suffix = period === "morning" ? "am" : "pm";
    if (mode === "from") return `from ${time} ${suffix}`;
    if (mode === "until") return `until ${time} ${suffix}`;
    return `${time} ${suffix}`;
  }
  const formats = TIME_FORMATS[language];
  if (!formats) return null;
  const word = period ? PERIODS[language][period][0] + " " : "";
  return formats[mode](word, time);
}

// Extra spellings of weekday names found in source wording.
const WEEKDAY_EXTRAS = {
  ta: { திங்கள்கிழமை: 1, செவ்வாய்கிழமை: 2, வியாழன்கிழமை: 4 },
  hi: { बृहस्पतिवार: 4 },
};
function weekdayIndex(token, language) {
  const index = WEEKDAYS[language]?.indexOf(token) ?? -1;
  if (index >= 0) return index;
  return WEEKDAY_EXTRAS[language]?.[token] ?? -1;
}
function monthIndex(token, language) {
  const months = MONTHS[language];
  if (!months) return -1;
  return months.findIndex((m) => m.toLowerCase() === token.toLowerCase());
}

// A segment made only of numbers, month names and weekday names.
function translateDate(segment, from, to) {
  if (!MONTHS[from] || !MONTHS[to]) return null;
  const parts = segment.split(/(\s+|[,./-])/);
  let changed = false,
    words = 0;
  const out = parts.map((part) => {
    if (!part || /^(\s+|[,./-])$/.test(part)) return part;
    if (/^\d{1,4}$/.test(part)) return part;
    const month = monthIndex(part, from);
    if (month >= 0) {
      changed = true;
      words++;
      return MONTHS[to][month];
    }
    const day = weekdayIndex(part, from);
    if (day >= 0) {
      changed = true;
      words++;
      return WEEKDAYS[to][day];
    }
    return null;
  });
  if (out.includes(null)) return null;
  // Numbers alone stay as they are; that is still a certain translation.
  return { text: out.join(""), words, changed };
}

/*
 * Approved standard phrases. Keys are meanings; every language must have
 * every key. Matched on the whole line, after trimming spaces.
 */
export const GLOSSARY = {
  invitation: {
    ta: "அழைப்பிதழ்",
    en: "Invitation",
    hi: "निमंत्रण",
    kn: "ಆಮಂತ್ರಣ",
    te: "ఆహ్వానం",
    ml: "ക്ഷണക്കത്ത്",
  },
  wedding: {
    ta: "திருமணம்",
    en: "Wedding",
    hi: "शुभ विवाह",
    kn: "ವಿವಾಹ",
    te: "వివాహం",
    ml: "വിവാഹം",
  },
  om: {
    ta: "ஓம்",
    en: "Om",
    hi: "ॐ",
    kn: "ಓಂ",
    te: "ఓం",
    ml: "ഓം",
  },
  muhurtham: {
    ta: "முகூர்த்தம்",
    en: "Muhurtham",
    hi: "शुभ मुहूर्त",
    kn: "ಮುಹೂರ್ತ",
    te: "ముహూర్తం",
    ml: "മുഹൂർത്തം",
  },
  reception: {
    ta: "வரவேற்பு",
    en: "Reception",
    hi: "स्वागत समारोह",
    kn: "ಆರತಕ್ಷತೆ",
    te: "విందు",
    ml: "സൽക്കാരം",
  },
  "wedding-invitation": {
    ta: "திருமண அழைப்பிதழ்",
    en: "Wedding Invitation",
    hi: "विवाह निमंत्रण",
    kn: "ವಿವಾಹ ಆಮಂತ್ರಣ",
    te: "వివాహ ఆహ్వానం",
    ml: "വിവാഹ ക്ഷണക്കത്ത്",
  },
  "wedding-reception": {
    ta: "திருமண வரவேற்பு",
    en: "Wedding Reception",
    hi: "विवाह स्वागत समारोह",
    kn: "ವಿವಾಹ ಆರತಕ್ಷತೆ",
    te: "వివాహ విందు",
    ml: "വിവാഹ സൽക്കാരം",
  },
  "wedding-invitation-formal": {
    ta: "மணவிழா அழைப்பு",
    en: "Wedding Invitation",
    hi: "विवाह निमंत्रण",
    kn: "ವಿವಾಹ ಆಮಂತ್ರಣ",
    te: "వివాహ ఆహ్వానం",
    ml: "വിവാഹ ക്ഷണക്കത്ത്",
  },
  "reception-invitation": {
    ta: "திருமண வரவேற்பு அழைப்பிதழ்",
    en: "Wedding Reception Invitation",
    hi: "विवाह स्वागत समारोह निमंत्रण",
    kn: "ವಿವಾಹ ಆರತಕ್ಷತೆ ಆಮಂತ್ರಣ",
    te: "వివాహ విందు ఆహ్వానం",
    ml: "വിവാഹ സൽക്കാര ക്ഷണക്കത്ത്",
  },
  "engagement-invitation": {
    ta: "நிச்சயதார்த்த அழைப்பிதழ்",
    en: "Engagement Invitation",
    hi: "सगाई निमंत्रण",
    kn: "ನಿಶ್ಚಿತಾರ್ಥ ಆಮಂತ್ರಣ",
    te: "నిశ్చితార్థ ఆహ్వానం",
    ml: "വിവാഹനിശ്ചയ ക്ഷണക്കത്ത്",
  },
  "birthday-celebration": {
    ta: "பிறந்தநாள் விழா",
    en: "Birthday Celebration",
    hi: "जन्मदिन समारोह",
    kn: "ಹುಟ್ಟುಹಬ್ಬದ ಸಮಾರಂಭ",
    te: "పుట్టినరోజు వేడుక",
    ml: "ജന്മദിനാഘോഷം",
  },
};
/*
 * Conventional invitation phrases, given to the AI as preferred renderings
 * (not whole-line replacements): parts of longer sentences, so wording stays
 * consistent across templates. Drafts until native review.
 */
export const PHRASEBOOK = [
  {
    ta: "குடும்பத்துடன் வருகை தந்து",
    en: "together with your family",
    hi: "सपरिवार पधारकर",
    kn: "ಸಕುಟುಂಬ ಸಮೇತರಾಗಿ ಆಗಮಿಸಿ",
    te: "సకుటుంబ సమేతంగా విచ్చేసి",
    ml: "കുടുംബസമേതം എത്തിച്ചേർന്ന്",
  },
  {
    ta: "அன்புடன் அழைக்கின்றோம்",
    en: "cordially invite you",
    hi: "सादर आमंत्रित करते हैं",
    kn: "ಆದರದಿಂದ ಆಹ್ವಾನಿಸುತ್ತೇವೆ",
    te: "సాదరంగా ఆహ్వానిస్తున్నాము",
    ml: "സ്നേഹപൂർവ്വം ക്ഷണിക്കുന്നു",
  },
  {
    ta: "மணமக்களை வாழ்த்த",
    en: "to bless the couple",
    hi: "वर-वधू को आशीर्वाद देने",
    kn: "ವಧೂವರರನ್ನು ಆಶೀರ್ವದಿಸಲು",
    te: "వధూవరులను ఆశీర్వదించడానికి",
    ml: "വധൂവരന്മാരെ ആശീർവദിക്കാൻ",
  },
  {
    ta: "மணமகனின் பெற்றோர்",
    en: "Parents of the Groom",
    hi: "वर के माता-पिता",
    kn: "ವರನ ತಂದೆ-ತಾಯಿ",
    te: "వరుని తల్లిదండ్రులు",
    ml: "വരന്റെ മാതാപിതാക്കൾ",
  },
  {
    ta: "மணமகளின் பெற்றோர்",
    en: "Parents of the Bride",
    hi: "वधू के माता-पिता",
    kn: "ವಧುವಿನ ತಂದೆ-ತಾಯಿ",
    te: "వధువు తల్లిదండ్రులు",
    ml: "വധുവിന്റെ മാതാപിതാക്കൾ",
  },
  {
    ta: "திரு.",
    en: "Mr.",
    hi: "श्री",
    kn: "ಶ್ರೀ",
    te: "శ్రీ",
    ml: "ശ്രീ",
  },
  {
    ta: "திருமதி.",
    en: "Mrs.",
    hi: "श्रीमती",
    kn: "ಶ್ರೀಮತಿ",
    te: "శ్రీమతి",
    ml: "ശ്രീമതി",
  },
  {
    ta: "திருமணம் நடைபெறும் இடம்",
    en: "Wedding Venue",
    hi: "विवाह स्थल",
    kn: "ವಿವಾಹ ಸ್ಥಳ",
    te: "వివాహ వేదిక",
    ml: "വിവാഹ വേദി",
  },
];

/**
 * Lines that continue one sentence share a group: PSD layers named
 * "Invitation line 1", "Invitation line 2"… or "Welcome blessing | line 1".
 */
export function lineGroup(label) {
  const match = /^(.*?)[\s|·:—-]*\bline\s*\d+\b/i.exec(String(label || ""));
  return match ? match[1].trim().toLowerCase() || null : null;
}

const normalize = (text) =>
  String(text || "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();

/** The approved phrase for a whole line, or null. */
export function glossaryTranslate(text, from, to) {
  const line = normalize(text);
  for (const [key, entry] of Object.entries(GLOSSARY)) {
    const source = entry[from];
    if (source && normalize(source).toLowerCase() === line.toLowerCase())
      return { key, text: entry[to] };
  }
  return null;
}

const SEPARATOR = /(\s*[·|•]\s*)/;
function translateLine(line, from, to) {
  if (!line.trim()) return { text: line, method: "keep" };
  const phrase = glossaryTranslate(line, from, to);
  if (phrase) return { text: phrase.text, method: "glossary" };
  const segments = line.split(SEPARATOR);
  let method = "keep";
  const out = [];
  for (const segment of segments) {
    if (SEPARATOR.test(segment) || !segment.trim()) {
      out.push(segment);
      continue;
    }
    const date = translateDate(segment.trim(), from, to);
    if (date) {
      out.push(date.text);
      if (date.changed) method = "fixed";
      continue;
    }
    const time = parseTime(segment.trim(), from);
    const timeText = time && formatTime(time, to);
    if (timeText) {
      out.push(timeText);
      method = "fixed";
      continue;
    }
    return null;
  }
  return { text: out.join(""), method };
}

/**
 * Translate a text with fixed rules only.
 * @returns {{text: string, method: "keep"|"fixed"|"glossary"} | null}
 *   null when any part of the text needs a person or the AI.
 */
export function translateFixed(text, from, to) {
  if (from === to) return { text, method: "keep" };
  const lines = String(text ?? "").split("\n");
  const results = lines.map((line) => translateLine(line, from, to));
  if (results.includes(null)) return null;
  const methods = results.map((r) => r.method);
  return {
    text: results.map((r) => r.text).join("\n"),
    method: methods.includes("glossary")
      ? "glossary"
      : methods.includes("fixed")
        ? "fixed"
        : "keep",
  };
}

/*
 * What a text layer holds, from its PSD layer name and its text. Decides how
 * it may be translated: names and places are transliterated, verses come
 * from an approved library, never from the AI.
 */
export function detectRole(layer) {
  const label = String(layer?.label || "").toLowerCase();
  const text = normalize(layer?.text);
  if (/^[A-Z&]{1,3}$/.test(text)) return "monogram";
  // Sacred verses only: never machine-translated, chosen from the library.
  if (/\b(kural|thirukkural|shloka|sloka|couplet|verse)\b/.test(label))
    return "verse";
  // A caption ("Groom family label", "Venue label") is wording, not a name.
  if (/\b(label|heading|title|header|occasion|caption)\b/.test(label))
    return "heading";
  if (/\b(date|day|month|year|time|weekday|schedule)\b/.test(label))
    return "date-time";
  if (
    /\b(groom|bride|name|names|couple|host|child|baby|father|mother)\b/.test(
      label,
    )
  )
    return "name";
  if (
    /\b(venue|hall|mandap|mandapam|temple|locality|address|city|place|location)\b/.test(
      label,
    )
  )
    return "place";
  return "other";
}

/**
 * The plan for one layer in one target language: the fixed translation when
 * there is one, otherwise how the line must be produced.
 */
export function planLayer(layer, from, to) {
  const role = detectRole(layer);
  if (role === "monogram" || /^[A-Za-z0-9\s&.,'’-]+$/.test(layer.text || ""))
    // Latin lettering (monograms, "ILAMARAN & POONGUZHALI") is design text
    // that stays as uploaded; the admin can still change it per language.
    return { role, method: "keep", text: layer.text };
  if (role === "verse") return { role, method: "verse", text: null };
  const fixed = translateFixed(layer.text, from, to);
  if (fixed && (fixed.method !== "keep" || /^[\d\s.,·/:–-]*$/.test(layer.text)))
    return { role, method: fixed.method, text: fixed.text };
  // The AI translates meaning and spells out proper names in the target
  // script; the role is a hint, and every result is checked and reviewed.
  return { role, method: "ai", text: null };
}
