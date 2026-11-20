export default function initialize(scope, services) {
  (() => {
    const treatments = {
      heritage: {
        latin: "Playfair Display",
        tamil: "Noto Serif Tamil",
        regional: "serif",
        weight: 700,
        names: 8.5,
        latinNames: 12.5,
        heading: 4.2,
        leading: 1.5,
        details: "date-led",
        arrangement: "stacked",
        body: 2.9,
        date: 6.2,
      },
      poetic: {
        latin: "Allura",
        tamil: "Arima",
        regional: "serif",
        weight: 400,
        names: 8.2,
        latinNames: 18,
        heading: 3.6,
        leading: 1.55,
        details: "inline",
        arrangement: "stacked",
        body: 2.9,
        date: 4,
      },
      formal: {
        latin: "Playfair Display",
        tamil: "Noto Serif Tamil",
        regional: "serif",
        weight: 400,
        names: 6.2,
        latinNames: 8.5,
        heading: 3.5,
        leading: 1.6,
        details: "date-led",
        arrangement: "stacked",
        body: 2.85,
        date: 5.3,
      },
      editorial: {
        latin: "Manrope",
        tamil: "Catamaran",
        regional: "sans",
        weight: 600,
        names: 10,
        latinNames: 12,
        heading: 3.7,
        leading: 1.3,
        details: "stack",
        arrangement: "stacked",
        body: 3,
        date: 3.3,
      },
      ceremonial: {
        latin: "Playfair Display",
        tamil: "Arima",
        regional: "serif",
        weight: 700,
        names: 7.6,
        latinNames: 10.5,
        heading: 5.4,
        leading: 1.5,
        details: "columns",
        arrangement: "staggered",
        body: 2.9,
        date: 3.2,
      },
      garden: {
        latin: "Cormorant Garamond",
        tamil: "Arima",
        regional: "serif",
        weight: 400,
        names: 7.5,
        latinNames: 13,
        heading: 3.7,
        leading: 1.55,
        details: "date-led",
        arrangement: "stacked",
        body: 2.9,
        date: 5.4,
      },
      minimal: {
        latin: "Cormorant Garamond",
        tamil: "Noto Serif Tamil",
        regional: "serif",
        weight: 400,
        names: 6.4,
        latinNames: 9.5,
        heading: 3.5,
        leading: 1.6,
        details: "inline",
        arrangement: "paired",
        body: 3,
        date: 3.6,
      },
      playful: {
        latin: "Bricolage Grotesque",
        tamil: "Catamaran",
        regional: "sans",
        weight: 600,
        names: 11,
        latinNames: 13,
        heading: 5.3,
        leading: 1.35,
        details: "columns",
        arrangement: "stacked",
        body: 3,
        date: 3.2,
        age: 22,
      },
      storybook: {
        latin: "Cormorant Garamond",
        tamil: "Arima",
        regional: "serif",
        weight: 600,
        names: 8.2,
        latinNames: 12,
        heading: 4.3,
        leading: 1.5,
        details: "date-led",
        arrangement: "stacked",
        body: 2.9,
        date: 5.2,
        age: 15,
      },
    };
    const designs = {
      2001: {
        treatment: "garden",
        latinNames: 13,
        names: 8,
        details: "inline",
      },
      2002: {
        treatment: "formal",
        latinNames: 11,
        names: 7,
        details: "inline",
        leading: 1.4,
      },
      2003: {
        treatment: "garden",
        latinNames: 15,
        names: 9,
        details: "inline",
      },
      2004: {
        treatment: "minimal",
        latinNames: 12,
        names: 8,
        arrangement: "stacked",
      },
      2005: {
        treatment: "storybook",
        latinNames: 14,
        names: 9,
        age: 14,
        details: "inline",
      },
      2006: {
        treatment: "formal",
        latinNames: 9,
        names: 6,
        details: "inline",
      },
      2007: {
        treatment: "garden",
        latinNames: 15,
        names: 9,
        details: "inline",
      },
      2008: {
        treatment: "garden",
        latinNames: 15,
        names: 9,
        details: "inline",
      },
      2009: {
        treatment: "garden",
        latinNames: 15,
        names: 9,
        details: "inline",
      },
      1001: {
        treatment: "poetic",
        latinNames: 19,
        names: 8.6,
      },
      1002: {
        treatment: "heritage",
        names: 9.2,
        latinNames: 13.5,
        date: 6.6,
      },
      1003: {
        treatment: "ceremonial",
        names: 8.4,
        heading: 5.2,
        arrangement: "stacked",
      },
      1004: {
        treatment: "garden",
        names: 7.2,
        latinNames: 12.5,
        heading: 3.5,
      },
      1005: {
        treatment: "storybook",
        names: 9,
        age: 17,
        latinNames: 14,
      },
      1006: {
        treatment: "editorial",
        names: 9,
        latinNames: 11.5,
        heading: 3.8,
      },
      1007: {
        treatment: "garden",
        names: 8.6,
        latinNames: 15,
        details: "inline",
      },
      1008: {
        treatment: "heritage",
        names: 6.2,
        latinNames: 8.2,
        weight: 600,
        date: 5.3,
      },
      1009: {
        treatment: "poetic",
        names: 7.7,
        latinNames: 17.5,
      },
      1010: {
        treatment: "formal",
        names: 6.7,
        latinNames: 9,
        arrangement: "staggered",
      },
      1011: {
        treatment: "minimal",
        names: 6.8,
        latinNames: 8.4,
        heading: 3.3,
      },
      1012: {
        treatment: "garden",
        names: 8,
        latinNames: 14.5,
        date: 5.7,
      },
      1101: {
        treatment: "heritage",
        names: 9.6,
        latinNames: 14,
        heading: 4.3,
      },
      1102: {
        treatment: "ceremonial",
        names: 7.7,
        heading: 5.5,
        weight: 700,
      },
      1103: {
        treatment: "poetic",
        names: 7.4,
        latinNames: 18.5,
        arrangement: "staggered",
      },
      1104: {
        treatment: "ceremonial",
        names: 7.2,
        heading: 4.7,
        details: "date-led",
      },
      1105: {
        treatment: "heritage",
        names: 8.1,
        heading: 3.8,
        date: 6,
      },
      1106: {
        treatment: "playful",
        tamil: "Arima",
        regional: "serif",
        weight: 700,
        names: 10,
        age: 21,
      },
      1107: {
        treatment: "storybook",
        names: 9.5,
        latinNames: 15,
        age: 16,
      },
      1108: {
        treatment: "playful",
        names: 11.5,
        latinNames: 14,
        age: 25,
        details: "inline",
      },
      1201: {
        treatment: "heritage",
        names: 9,
        latinNames: 13,
        heading: 4.1,
        gap: 1.2,
        mainGap: 1.4,
      },
      1202: {
        treatment: "editorial",
        names: 9.4,
        latinNames: 11,
        heading: 3.6,
      },
      1203: {
        treatment: "poetic",
        names: 8.5,
        latinNames: 17.5,
        details: "date-led",
        date: 5.2,
        mainGap: 1.5,
      },
      1204: {
        treatment: "ceremonial",
        names: 7.8,
        heading: 4.4,
        arrangement: "stacked",
      },
      1205: {
        treatment: "minimal",
        names: 6.8,
        latinNames: 9.2,
        heading: 3.4,
      },
      1206: {
        treatment: "formal",
        names: 5.7,
        latinNames: 7.8,
        heading: 3.6,
        date: 5.8,
      },
      1207: {
        treatment: "garden",
        names: 7.8,
        latinNames: 13.8,
        date: 5.6,
      },
      1208: {
        treatment: "formal",
        names: 6.5,
        latinNames: 9.5,
        heading: 3.4,
        arrangement: "staggered",
      },
      1209: {
        treatment: "playful",
        names: 10.5,
        latinNames: 13.5,
        age: 20,
        details: "date-led",
        date: 5.3,
      },
      1210: {
        treatment: "storybook",
        tamil: "Catamaran",
        regional: "sans",
        names: 9.4,
        latinNames: 13.5,
        age: 18,
      },
      1211: {
        treatment: "storybook",
        names: 9.2,
        latinNames: 14.5,
        age: 16,
        details: "inline",
      },
      1212: {
        treatment: "playful",
        names: 9.5,
        latinNames: 12,
        age: 23,
        heading: 4.9,
      },
      1213: {
        treatment: "editorial",
        names: 10.2,
        latinNames: 12.5,
        heading: 3.5,
      },
      1214: {
        treatment: "minimal",
        names: 6.7,
        latinNames: 8.8,
        heading: 3.4,
        date: 3.8,
      },
      1215: {
        treatment: "poetic",
        names: 8.1,
        latinNames: 18.2,
        heading: 3.7,
      },
      1216: {
        treatment: "playful",
        names: 10.8,
        latinNames: 14,
        age: 24,
        heading: 5.1,
      },
      1217: {
        treatment: "garden",
        names: 7.5,
        latinNames: 13.5,
        heading: 3.5,
        date: 5.4,
      },
      1218: {
        treatment: "poetic",
        names: 8.3,
        latinNames: 19.5,
        heading: 3.4,
      },
      1219: {
        treatment: "heritage",
        names: 8.8,
        latinNames: 13,
        heading: 4,
        date: 6.4,
        gap: 1.2,
        mainGap: 1.4,
      },
      1220: {
        treatment: "formal",
        names: 6.3,
        latinNames: 9.2,
        heading: 3.3,
        arrangement: "paired",
        date: 5.6,
      },
    };
    const scripts = {
      ta: "Tamil",
      te: "Telugu",
      kn: "Kannada",
      ml: "Malayalam",
      hi: "Devanagari",
    };
    function forDesign(id, language) {
      const chosen = designs[id] || {
        treatment: "formal",
      };
      const t = {
        ...treatments[chosen.treatment],
        ...chosen,
      };
      const latin = language === "en";
      const serif = `Noto Serif ${scripts[language]}`;
      const sans = `Noto Sans ${scripts[language]}`;
      t.family = latin
        ? t.latin
        : language === "ta"
          ? t.tamil
          : t.regional === "sans"
            ? sans
            : serif;
      t.supporting = latin ? "Manrope" : sans;
      t.titleFamily = latin
        ? t.treatment === "editorial" || t.treatment === "playful"
          ? "Manrope"
          : "Cormorant Garamond"
        : t.family;
      if (latin) {
        t.names = t.latinNames;
        t.leading =
          t.family === "Allura"
            ? 1.05
            : t.family === "Cormorant Garamond"
              ? 1.08
              : 1.2;
        if (t.family === "Allura") t.weight = 400;
        if (t.family === "Cormorant Garamond")
          t.weight = Math.min(t.weight, 600);
        t.heading *= 1.15;
      } else if (t.family.startsWith("Noto Sans"))
        t.weight = Math.min(t.weight, 600);
      if (t.arrangement === "paired") t.names *= 0.82;
      t.age = t.age || 14;
      t.gap = t.gap || 2;
      t.mainGap = t.mainGap || 2.4;
      return t;
    }
    services.InvitationTypography = Object.freeze({
      forDesign,
    });
  })();
}
