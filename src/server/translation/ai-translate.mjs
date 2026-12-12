// AI translation of invitation wording, with independent checks and repair.
//
// Only lines the fixed rules (template-translation.js) cannot translate are
// translated here, but the model always sees the whole card in reading
// order. For one target language:
//   1. names: every proper name is spelled once in the target script, and
//      that spelling is required everywhere it appears;
//   2. translate: meaning in formal invitation register, sentence groups
//      translated as one sentence and split back line for line, using the
//      approved phrasebook;
//   3. back-translate into English WITHOUT the source (independent check);
//   4. compare source and back-translation per line (sentence groups judged
//      as a whole);
//   5. repair: lines that fail a check go back with the reason, are fixed
//      and checked again (up to REPAIR_ROUNDS times); the best version wins.
// Deterministic checks (script, digits, line breaks, names) run on every
// version. Results remain drafts for human approval.
import {
  PHRASEBOOK,
  scriptReport,
} from "../../features/personalization/template-translation.js";

const LANGUAGE_NAMES = {
  ta: "Tamil",
  en: "English",
  hi: "Hindi",
  kn: "Kannada",
  te: "Telugu",
  ml: "Malayalam",
};
const ENDPOINT = "https://api.openai.com/v1/responses";
const DEFAULT_MODEL = "gpt-6.2-astra";
/** The model to use: OPENAI_TRANSLATION_MODEL when set, else the default. */
export const translationModel = (env = process.env) =>
  env.OPENAI_TRANSLATION_MODEL?.trim() || DEFAULT_MODEL;
const REPAIR_ROUNDS = 2;
// How Tamil sounds are usually written in each script's printed names.
const NAME_CONVENTIONS = {
  hi: "Hindi readers write Tamil ள and ழ as ल (never ळ) and ற as र: இளமாறன் → इलमारन, பூங்குழலி → पूंगुलली, வடவள்ளி → वडवल्ली.",
  en: "Use the usual English spelling of Indian names, in Title Case: செந்தில்குமார் → Senthilkumar, கோயம்புத்தூர் → Coimbatore.",
};

/**
 * A failed call to the translation service. `retryable` is false when
 * repeating the same request cannot succeed (refused key, no credits).
 */
export class TranslationServiceError extends Error {
  constructor(status, detail) {
    super(`Translation service error ${status}: ${detail || "no details"}`);
    this.name = "TranslationServiceError";
    this.status = status;
    this.outOfCredit =
      status === 429 && /credit|quota|billing/i.test(detail || "");
    this.retryable =
      !this.outOfCredit && (status === 408 || status === 429 || status >= 500);
  }
}

async function structured({
  apiKey,
  model,
  system,
  user,
  name,
  schema,
  signal,
  usage,
}) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      reasoning: { effort: "high" },
      input: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      text: { format: { type: "json_schema", name, schema, strict: true } },
    }),
    signal: signal ?? AbortSignal.timeout(300000),
    redirect: "error",
  });
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new TranslationServiceError(response.status, body?.error?.message);
  if (usage) {
    usage.requests += 1;
    usage.inputTokens += body?.usage?.input_tokens || 0;
    usage.outputTokens += body?.usage?.output_tokens || 0;
  }
  const text = body?.output
    ?.flatMap((item) => (item.type === "message" ? item.content : []))
    .find((part) => part.type === "output_text")?.text;
  if (!text) throw new Error("The translation service returned no text.");
  return JSON.parse(text);
}

const objectArray = (key, properties, count) => ({
  type: "object",
  properties: {
    [key]: {
      type: "array",
      items: {
        type: "object",
        properties,
        required: Object.keys(properties),
        additionalProperties: false,
      },
      ...(count === undefined ? {} : { minItems: count, maxItems: count }),
    },
  },
  required: [key],
  additionalProperties: false,
});
const lineSchema = (count) =>
  objectArray(
    "lines",
    { id: { type: "string" }, text: { type: "string" } },
    count,
  );

function byId(result, lines) {
  const map = new Map(result.lines.map((l) => [l.id, l.text]));
  for (const line of lines)
    if (typeof map.get(line.id) !== "string")
      throw new Error("The translation service skipped a line.");
  return map;
}

const rank = { match: 0, minor: 1, mismatch: 2, unchecked: 3 };
const digits = (text) => (text.match(/\d+/g) || []).join(",");

/**
 * Compares source lines with English back-translations of their
 * translation. Exported so its strictness can be tested with known errors.
 * @returns {Promise<{lines: {id: string, verdict: "match"|"minor"|"mismatch", reason: string}[]}>}
 */
function compareMeaning({
  apiKey,
  model = DEFAULT_MODEL,
  signal,
  from,
  to,
  items,
}) {
  const source = LANGUAGE_NAMES[from],
    target = LANGUAGE_NAMES[to];
  return structured({
    apiKey,
    model,
    signal,
    name: "comparison",
    schema: objectArray(
      "lines",
      {
        id: { type: "string" },
        verdict: { type: "string", enum: ["match", "minor", "mismatch"] },
        reason: { type: "string" },
      },
      items.length,
    ),
    system: [
      `For each line, compare the original ${source} wording with an English back-translation of its ${target} translation.`,
      "Lines sharing a group are one sentence: judge the group's combined meaning; a line is 'mismatch' only if its part of the sentence is wrong or missing.",
      "verdict 'match': same meaning and tone. Natural invitation phrasing that a native reader would choose counts as a match (for example 'with God's grace' for 'filled with God's grace').",
      "verdict 'minor': same meaning, but a noticeable shift in tone or emphasis.",
      "verdict 'mismatch': any change of meaning, an added or missing idea or emphasis word, a wrong name, or a wrong number.",
      "reason: one short English sentence; for 'match' say what the line says.",
    ].join("\n"),
    user: JSON.stringify(items),
  });
}

/**
 * @param {object} options
 * @param {string} options.apiKey
 * @param {string} options.from   source language code
 * @param {string} options.to     target language code
 * @param {{id: string, label: string, role: string, text: string, group?: string|null}[]} options.lines
 *   lines to translate
 * @param {{id: string, label: string, text: string, translation?: string, group?: string|null}[]} [options.card]
 *   every text line of the card in reading order, translated or not
 * @param {string} [options.occasion]
 * @param {string} [options.model]
 * @param {AbortSignal} [options.signal]
 * @param {{requests: number, inputTokens: number, outputTokens: number}} [options.usage]
 *   totals added to for every service call, for cost tracking
 */
export async function translateWithCheck({
  apiKey,
  from,
  to,
  lines,
  card = lines,
  occasion = "wedding",
  model = DEFAULT_MODEL,
  signal,
  usage,
}) {
  if (!apiKey) throw new Error("OPENAI_API_KEY is not configured.");
  if (!lines.length) return { lines: {}, names: [] };
  const source = LANGUAGE_NAMES[from],
    target = LANGUAGE_NAMES[to];
  const ask = (options) =>
    structured({ apiKey, model, signal, usage, ...options });
  const scriptName =
    target === "English" ? "English (Latin letters)" : `${target} script`;
  const pending = new Set(lines.map((l) => l.id));
  const cardText = JSON.stringify(
    card.map(({ id, label, text, translation, group }) => ({
      id,
      label,
      group: group || null,
      text,
      ...(translation ? { already_translated: translation } : {}),
      translate: pending.has(id),
    })),
  );
  const phrasebook = PHRASEBOOK.map((p) => `${p[from]} → ${p[to]}`).join("\n");

  // 1. Proper names, spelled once for the whole card.
  const names = (
    await ask({
      name: "names",
      schema: objectArray("names", {
        source: { type: "string" },
        target: { type: "string" },
      }),
      system: [
        `List every proper name in this ${source} ${occasion} invitation: people, family names, towns, localities and wedding halls.`,
        `For each, give its spelling in ${scriptName}, phonetically as the name is pronounced, never translated.`,
        NAME_CONVENTIONS[to] ||
          `Use the spelling a ${target} reader expects for a Tamil name or place, with the native ${target} letters for its sounds.`,
        `Use the well-known ${target} spelling of famous places.`,
        "Do not list titles (Mr., Mrs.), common nouns or words like 'wedding hall' on their own; list a hall's full proper name as written.",
      ].join("\n"),
      user: cardText,
    })
  ).names.filter((n) => n.source.trim() && n.target.trim());
  const nameList = names.map((n) => `${n.source} → ${n.target}`).join("\n");

  const rules = [
    `You translate the printed wording of an Indian ${occasion} invitation from ${source} to ${target}.`,
    `Write as a respected ${target} ${occasion} invitation is printed: formal, warm, natural ${target}, never word-for-word.`,
    "You receive every line of the card in reading order. Translate only lines marked translate: true; the rest are context (some show their approved translation).",
    "Rules:",
    "- Each line keeps the meaning of its own source line. Do not move ideas between lines.",
    "- Lines with the same group form one sentence split across lines: translate the sentence as a whole, then divide it over the same lines in the same order, each line carrying its source line's part.",
    "- Never add or drop anything: no extra adjectives (such as 'auspicious'), no emphasis words (such as ही / ಏ / ే / 'alone', 'only'), no explanations.",
    "- Proper names must use exactly these spellings:",
    nameList || "(none)",
    "- Prefer these approved renderings when the phrase occurs:",
    phrasebook,
    "- Keep every digit, date and time exactly as written; keep separators such as · – , and the same number of line breaks.",
    `- Use only ${scriptName} for words.`,
  ].join("\n");

  // 2. Translate.
  const toTranslate = card.filter((l) => pending.has(l.id));
  const current = byId(
    await ask({
      name: "translation",
      schema: lineSchema(toTranslate.length),
      system: rules + "\nReturn each translated line with its id.",
      user: cardText,
    }),
    toTranslate,
  );

  const sourceById = new Map(lines.map((l) => [l.id, l]));
  const groupOf = (id) => card.find((l) => l.id === id)?.group || null;

  // 3–4. Back-translate blind, then compare; returns per-line verdicts.
  async function check(ids) {
    // English needs no back-translation: compare it with the source as is.
    const back =
      to === "en"
        ? new Map(ids.map((id) => [id, current.get(id)]))
        : byId(
            await ask({
              name: "back_translation",
              schema: lineSchema(ids.length),
              system: [
                `Translate each line of this ${target} ${occasion} invitation into plain, literal English, line by line.`,
                "Spell proper names as they sound. Do not improve or interpret the wording.",
              ].join("\n"),
              user: JSON.stringify(
                ids.map((id) => ({ id, text: current.get(id) })),
              ),
            }),
            ids.map((id) => ({ id })),
          );
    const verdicts = await compareMeaning({
      apiKey,
      model,
      signal,
      from,
      to,
      items: ids.map((id) => ({
        id,
        group: groupOf(id),
        original: sourceById.get(id).text,
        back_translation: back.get(id),
      })),
    });
    const result = new Map();
    for (const id of ids) {
      const v = verdicts.lines.find((x) => x.id === id);
      result.set(id, {
        backTranslation: back.get(id),
        verdict: v?.verdict || "unchecked",
        reason: v?.reason || "",
      });
    }
    return result;
  }

  function hardFlags(id) {
    const text = current.get(id);
    const line = sourceById.get(id);
    const flags = [];
    const script = scriptReport(text, to);
    if (!script.ok) flags.push(`Contains ${script.foreign.join(", ")} letters`);
    if (digits(text) !== digits(line.text)) flags.push("Numbers differ");
    if (text.split("\n").length !== line.text.split("\n").length)
      flags.push("Line breaks differ");
    if (!text.trim()) flags.push("Empty");
    for (const n of names)
      if (line.text.includes(n.source) && !text.includes(n.target))
        flags.push(`Name should be spelled ${n.target}`);
    return flags;
  }

  const ids = toTranslate.map((l) => l.id);
  let checks = await check(ids);
  const best = new Map(
    ids.map((id) => [
      id,
      { text: current.get(id), ...checks.get(id), flags: hardFlags(id) },
    ]),
  );
  const needsWork = (r) => r.flags.length || r.verdict !== "match";

  // 5. Repair what failed, then check again; keep the better version.
  for (let round = 1; round <= REPAIR_ROUNDS; round++) {
    const failing = ids.filter((id) => needsWork(best.get(id)));
    if (!failing.length) break;
    // Repair whole sentence groups together so they stay consistent.
    const groups = new Set(failing.map(groupOf).filter(Boolean));
    const repair = ids.filter(
      (id) => failing.includes(id) || groups.has(groupOf(id)),
    );
    const fixed = byId(
      await ask({
        name: "repair",
        schema: lineSchema(repair.length),
        system:
          rules +
          "\nSome of your earlier translations failed review. Rewrite each listed line so it fixes the problem while following every rule. Return each listed line with its id.",
        user: JSON.stringify({
          card: JSON.parse(cardText),
          fix: repair.map((id) => ({
            id,
            group: groupOf(id),
            original: sourceById.get(id).text,
            current_translation: best.get(id).text,
            problem:
              [...best.get(id).flags, best.get(id).reason]
                .filter(Boolean)
                .join(" ") || "Keep consistent with the rest of its sentence.",
          })),
        }),
      }),
      repair.map((id) => ({ id })),
    );
    for (const id of repair) current.set(id, fixed.get(id));
    checks = await check(repair);
    for (const id of repair) {
      const candidate = {
        text: current.get(id),
        ...checks.get(id),
        flags: hardFlags(id),
      };
      const previous = best.get(id);
      const better =
        candidate.flags.length < previous.flags.length ||
        (candidate.flags.length === previous.flags.length &&
          rank[candidate.verdict] <= rank[previous.verdict]);
      if (better) best.set(id, { ...candidate, repaired: round });
    }
  }

  const result = {};
  for (const id of ids) {
    const r = best.get(id);
    const flags = [...r.flags];
    if (r.verdict === "mismatch") flags.push("Meaning differs: " + r.reason);
    if (r.verdict === "unchecked") flags.push("Not checked");
    result[id] = {
      text: r.text,
      backTranslation: r.backTranslation,
      verdict: r.verdict,
      reason: r.reason,
      repaired: r.repaired || 0,
      flags,
    };
  }
  return { lines: result, names };
}
