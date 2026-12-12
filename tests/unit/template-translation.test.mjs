import test from "node:test";
import assert from "node:assert/strict";
import {
  GLOSSARY,
  PHRASEBOOK,
  lineGroup,
  TRANSLATION_LANGUAGES,
  detectRole,
  glossaryTranslate,
  planLayer,
  scriptReport,
  translateFixed,
} from "../../src/features/personalization/template-translation.js";

const fixed = (text, to, from = "ta") => translateFixed(text, from, to)?.text;

test("dates and weekday-time lines translate exactly into every language", () => {
  assert.equal(fixed("டிசம்பர் 2026", "hi"), "दिसंबर 2026");
  assert.equal(fixed("14 பிப்ரவரி 2027", "en"), "14 February 2027");
  assert.equal(fixed("டிசம்பர் 2026", "ml"), "ഡിസംബർ 2026");
  assert.equal(
    fixed("திங்கட்கிழமை · மாலை 6.00 மணி முதல்", "hi"),
    "सोमवार · सायं 6.00 बजे से",
  );
  assert.equal(
    fixed("திங்கட்கிழமை · மாலை 6.00 மணி முதல்", "en"),
    "Monday · from 6.00 pm",
  );
  assert.equal(
    fixed("திங்கட்கிழமை · மாலை 6.00 மணி முதல்", "kn"),
    "ಸೋಮವಾರ · ಸಂಜೆ 6.00 ಗಂಟೆಯಿಂದ",
  );
  assert.equal(
    fixed("திங்கட்கிழமை · மாலை 6.00 மணி முதல்", "te"),
    "సోమవారం · సాయంత్రం 6.00 గంటల నుండి",
  );
  assert.equal(
    fixed("திங்கட்கிழமை · மாலை 6.00 மணி முதல்", "ml"),
    "തിങ്കളാഴ്ച · വൈകുന്നേരം 6.00 മണി മുതൽ",
  );
  assert.equal(fixed("காலை 9.00 - 10.30 மணி", "en"), "9.00 - 10.30 am");
  assert.equal(fixed("காலை 9.00 - 10.30 மணி", "hi"), "सुबह 9.00 - 10.30 बजे");
  assert.equal(
    fixed("காலை 9.00 – 10.30 மணி", "te"),
    "ఉదయం 9.00 – 10.30 గంటలకు",
  );
  assert.equal(fixed("01 · 11 · 2026", "te"), "01 · 11 · 2026");
  assert.equal(fixed("14", "kn"), "14");
});

test("English source times read am and pm", () => {
  assert.equal(
    fixed("Monday · from 6.00 pm", "ta", "en"),
    "திங்கட்கிழமை · மாலை 6.00 மணி முதல்",
  );
  assert.equal(fixed("9.00am", "hi", "en"), "सुबह 9.00 बजे");
  assert.equal(fixed("2.30 pm", "ta", "en"), "மதியம் 2.30 மணி");
  assert.equal(fixed("9.30 pm", "hi", "en"), "रात 9.30 बजे");
});

test("anything not fully understood is refused, never guessed", () => {
  for (const text of [
    "அண்ணா நகர், சென்னை",
    "ஸ்ரீ லட்சுமி திருமண மண்டபம்",
    "நவீன்குமார்",
    "டிசம்பர் 2026 அன்று",
    "மாலை 6.00 7.00 மணி",
    "மாலை காலை 6.00 மணி",
  ])
    assert.equal(translateFixed(text, "ta", "hi"), null, text);
  assert.equal(translateFixed("6.00 மணி முதல்", "ta", "en"), null);
  // Digits are the same in every language, so they are copied unchanged.
  assert.deepEqual(translateFixed("6.00", "ta", "hi"), {
    text: "6.00",
    method: "keep",
  });
  assert.equal(fixed("6.00 மணி முதல்", "hi"), "6.00 बजे से");
});

test("standard phrases come from the glossary, which covers every language", () => {
  for (const [key, entry] of Object.entries(GLOSSARY))
    for (const language of TRANSLATION_LANGUAGES)
      assert(entry[language]?.trim(), `${key} lacks ${language}`);
  assert.deepEqual(glossaryTranslate("  திருமண   வரவேற்பு ", "ta", "te"), {
    key: "wedding-reception",
    text: "వివాహ విందు",
  });
  assert.equal(fixed("அழைப்பிதழ்", "en"), "Invitation");
  assert.equal(translateFixed("அழைப்பிதழ்", "ta", "hi").method, "glossary");
});

test("script check flags text in the wrong script", () => {
  assert.deepEqual(scriptReport("सोमवार · सायं 6.00 बजे से", "hi"), {
    ok: true,
    foreign: [],
  });
  assert.deepEqual(scriptReport("मंगलम् गरुड़ध्वजः।", "hi").ok, true);
  assert.deepEqual(scriptReport("सोमवार திங்கள்", "hi"), {
    ok: false,
    foreign: ["Tamil"],
  });
  assert.equal(scriptReport("നവീൻ‌കുമാർ", "ml").ok, true);
  assert.deepEqual(scriptReport("Divya दिव्या", "en").foreign, ["Devanagari"]);
  assert.equal(scriptReport("शुभ॥", "kn").ok, false);
});

test("layer roles decide how each line may be produced", () => {
  const plan = (label, text) =>
    planLayer({ label, text, type: "text" }, "ta", "hi");
  assert.deepEqual(plan("Kural · first line", "அன்பும் அறனும்"), {
    role: "verse",
    method: "verse",
    text: null,
  });
  assert.equal(plan("Groom name", "நவீன்குமார்").method, "ai");
  assert.equal(plan("Groom name", "நவீன்குமார்").role, "name");
  assert.equal(plan("Groom family label", "மணமகனின் பெற்றோர்").role, "heading");
  assert.equal(plan("Venue label", "திருமணம் நடைபெறும் இடம்").role, "heading");
  assert.equal(plan("Welcome blessing | line 1", "உங்கள் வருகையும்").method, "ai");
  assert.equal(
    plan("English names | editable", "ILAMARAN  &  POONGUZHALI").method,
    "keep",
  );
  assert.equal(plan("Sacred opening", "ஓம்").text, "ॐ");
  assert.equal(plan("Muhurtham heading", "முகூர்த்தம்").text, "शुभ मुहूर्त");
  assert.equal(plan("N · live gold letter", "N").method, "keep");
  assert.equal(plan("Date · day", "14").method, "keep");
  assert.equal(plan("Title line 2", "அழைப்பிதழ்").text, "निमंत्रण");
  assert.equal(plan("Wishes", "அன்புடன் அழைக்கிறோம்").method, "ai");
  assert.equal(detectRole({ label: "Bride name", text: "திவ்யா" }), "name");
});

test("phrasebook covers every language and sentence groups are recognised", () => {
  for (const entry of PHRASEBOOK)
    for (const language of TRANSLATION_LANGUAGES)
      assert(entry[language]?.trim(), `${entry.ta} lacks ${language}`);
  assert.equal(lineGroup("Invitation line 2"), "invitation");
  assert.equal(lineGroup("Welcome blessing | line 1"), "welcome blessing");
  assert.equal(lineGroup("Groom name | editable"), null);
  assert.equal(lineGroup("Kural · first line"), null);
  assert.equal(fixed("மணவிழா அழைப்பு", "hi"), "विवाह निमंत्रण");
});
