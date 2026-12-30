import { IndicTransliterator } from "@cloudrumbles/indic-transliterate";

export const runtime = "nodejs";

const supportedLanguages = new Set(["ta", "hi", "te", "kn", "ml"]);
const virama: Record<string, string> = {
  ta: "்",
  hi: "्",
  te: "్",
  kn: "್",
  ml: "്",
};
const engine = new IndicTransliterator({ beamWidth: 5, maxLen: 32 });

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ suggestions: [] }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ suggestions: [] }, { status: 400 });
  }

  if (!body || typeof body !== "object")
    return Response.json({ suggestions: [] }, { status: 400 });

  const { word, language } = body as {
    word?: unknown;
    language?: unknown;
  };
  if (
    typeof word !== "string" ||
    word.length > 40 ||
    !/^[a-z]+(?:['-][a-z]+)*$/i.test(word) ||
    typeof language !== "string" ||
    !supportedLanguages.has(language)
  ) {
    return Response.json({ suggestions: [] }, { status: 400 });
  }

  try {
    const suggestions = await engine.transliterate(
      word.toLowerCase(),
      language,
      5,
    );
    const mark = virama[language];
    const candidates =
      word.length === 1
        ? suggestions.flatMap((suggestion) =>
            suggestion.endsWith(mark) && suggestion.length > mark.length
              ? [suggestion.slice(0, -mark.length), suggestion]
              : [suggestion],
          )
        : suggestions;
    return Response.json({ suggestions: [...new Set(candidates)].slice(0, 5) });
  } catch {
    return Response.json({ suggestions: [] }, { status: 503 });
  }
}
