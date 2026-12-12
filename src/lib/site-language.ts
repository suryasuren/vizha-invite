// Website language for the localized parts of the public site (header menu,
// announcement bar, home "Shop by occasion" and "Featured designs").
// This is separate from the invitation language a visitor previews designs in.
//
// The choice is kept in a cookie so the server renders the right language on
// the first paint, and the URL stays the same for every language.
//
// Translations are drafts and should be reviewed by a native speaker before
// launch. Every language must provide every key (the SiteMessages type
// enforces it); unknown languages fall back to English.

export const siteLanguages = ["en", "ta", "ml", "te", "kn", "hi"] as const;
export type SiteLanguage = (typeof siteLanguages)[number];

export const SITE_LANGUAGE_COOKIE = "vizha-site-language";

/** Each language's name written in its own script, for the switcher. */
export const siteLanguageNames: Record<SiteLanguage, string> = {
  en: "English",
  ta: "தமிழ்",
  ml: "മലയാളം",
  te: "తెలుగు",
  kn: "ಕನ್ನಡ",
  hi: "हिन्दी",
};

export function parseSiteLanguage(value?: string | null): SiteLanguage {
  return siteLanguages.includes(value as SiteLanguage)
    ? (value as SiteLanguage)
    : "en";
}

/** Browser only: the language saved by the switcher. */
export function siteLanguageFromCookie(): SiteLanguage {
  const match = document.cookie.match(
    new RegExp(`(?:^|; )${SITE_LANGUAGE_COOKIE}=([^;]*)`),
  );
  return parseSiteLanguage(match?.[1]);
}

/** Browser only: remember the choice for a year. */
export function saveSiteLanguage(language: SiteLanguage) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${SITE_LANGUAGE_COOKIE}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

export type HomeOccasion =
  | "wedding"
  | "engagement"
  | "birthday"
  | "baby-shower"
  | "housewarming"
  | "ear-piercing"
  | "naming"
  | "manjal-neerattu-vizha";

type FeaturedFilter = "all" | "wedding" | "engagement" | "celebrations";

export type SiteMessages = {
  languageLabel: string;
  nav: {
    eInvitations: string;
    printedCards: string;
    videoInvites: string;
    weddingWebsites: string;
  };
  announcement: { text: string; browse: string };
  occasions: {
    title: string;
    subtitle: string;
    viewAll: string;
    cards: Record<HomeOccasion, { name: string; sub: string }>;
  };
  featured: {
    title: string;
    subtitle: string;
    seeAll: string;
    /** Wraps the count shown after "See all" (hidden on small screens). */
    seeAllCount: (count: string) => string;
    tabs: Record<FeaturedFilter, string>;
    tabsLabel: string;
    browseLabel: string;
    railLabel: string;
    previous: string;
    next: string;
    preview: string;
    /** "11 wedding designs"; occasion is "all" for every design. */
    designs: (count: number, occasion: FeaturedFilter) => string;
    position: (first: number, last: number, total: number) => string;
    fullCollection: string;
    noInvitations: string;
    madeToBeYours: string;
    endHint: string;
    explore: string;
  };
};

const en: SiteMessages = {
  languageLabel: "Website language",
  nav: {
    eInvitations: "E-invitations",
    printedCards: "Printed cards",
    videoInvites: "Video invites",
    weddingWebsites: "Wedding websites",
  },
  announcement: {
    text: "Every design previews in Tamil, Telugu, Kannada, Malayalam, Hindi and English",
    browse: "Browse designs",
  },
  occasions: {
    title: "Shop by occasion",
    subtitle: "Find designs made for each of your family’s celebrations.",
    viewAll: "View all occasions",
    cards: {
      wedding: { name: "Wedding", sub: "Muhurtham & kalyanam" },
      engagement: { name: "Engagement", sub: "Nichayathartham" },
      birthday: { name: "Birthday", sub: "First birthdays and more" },
      "baby-shower": { name: "Baby shower", sub: "Valaikaapu & seemantham" },
      housewarming: { name: "Housewarming", sub: "Griha pravesam" },
      "ear-piercing": { name: "Kaathani Vizha", sub: "Ear-piercing ceremony" },
      naming: { name: "Naming ceremony", sub: "Namakaranam & thottil" },
      "manjal-neerattu-vizha": {
        name: "Manjal Neerattu Vizha",
        sub: "Coming-of-age ceremony",
      },
    },
  },
  featured: {
    title: "Featured designs",
    subtitle: "Find an invitation that feels like you.",
    seeAll: "See all",
    seeAllCount: (count) => ` ${count}`,
    tabs: {
      all: "All",
      wedding: "Wedding",
      engagement: "Engagement",
      celebrations: "Celebrations",
    },
    tabsLabel: "Filter featured invitations by occasion",
    browseLabel: "Browse featured designs",
    railLabel: "Featured invitations. Use left and right arrow keys to browse.",
    previous: "Previous design",
    next: "Next design",
    preview: "Preview",
    designs: (count, occasion) =>
      `${count}${
        {
          all: "",
          wedding: " wedding",
          engagement: " engagement",
          celebrations: " celebration",
        }[occasion]
      } designs`,
    position: (first, last, total) => `${first}–${last} of ${total} featured`,
    fullCollection: "Full collection",
    noInvitations: "No invitations available",
    madeToBeYours: "Made to be yours.",
    endHint: "Find the one that feels like your celebration.",
    explore: "Explore the collection",
  },
};

const ta: SiteMessages = {
  languageLabel: "இணையதள மொழி",
  nav: {
    eInvitations: "இ-அழைப்பிதழ்கள்",
    printedCards: "அச்சு அழைப்பிதழ்கள்",
    videoInvites: "வீடியோ அழைப்பிதழ்கள்",
    weddingWebsites: "திருமண இணையதளங்கள்",
  },
  announcement: {
    text: "ஒவ்வொரு வடிவமைப்பையும் தமிழ், தெலுங்கு, கன்னடம், மலையாளம், இந்தி, ஆங்கிலத்தில் முன்னோட்டம் பார்க்கலாம்",
    browse: "வடிவமைப்புகளைப் பார்க்க",
  },
  occasions: {
    title: "நிகழ்வு வாரியாகத் தேர்வு செய்யுங்கள்",
    subtitle: "உங்கள் குடும்பத்தின் ஒவ்வொரு கொண்டாட்டத்திற்கும் உருவாக்கப்பட்ட வடிவமைப்புகள்.",
    viewAll: "அனைத்து நிகழ்வுகளும்",
    cards: {
      wedding: { name: "திருமணம்", sub: "முகூர்த்தம் & கல்யாணம்" },
      engagement: { name: "நிச்சயதார்த்தம்", sub: "மண உறுதி விழா" },
      birthday: { name: "பிறந்தநாள்", sub: "முதல் பிறந்தநாள் மற்றும் பல" },
      "baby-shower": { name: "வளைகாப்பு", sub: "வளைகாப்பு & சீமந்தம்" },
      housewarming: { name: "புதுமனை புகுவிழா", sub: "கிரகப்பிரவேசம்" },
      "ear-piercing": { name: "காதணி விழா", sub: "காது குத்தும் விழா" },
      naming: { name: "பெயர் சூட்டு விழா", sub: "நாமகரணம் & தொட்டில்" },
      "manjal-neerattu-vizha": {
        name: "மஞ்சள் நீராட்டு விழா",
        sub: "பூப்புனித நீராட்டு விழா",
      },
    },
  },
  featured: {
    title: "சிறப்பு வடிவமைப்புகள்",
    subtitle: "உங்களைப் போலவே உணரும் அழைப்பிதழைக் கண்டறியுங்கள்.",
    seeAll: "அனைத்தையும் பார்க்க",
    seeAllCount: (count) => ` (${count})`,
    tabs: {
      all: "அனைத்தும்",
      wedding: "திருமணம்",
      engagement: "நிச்சயதார்த்தம்",
      celebrations: "கொண்டாட்டங்கள்",
    },
    tabsLabel: "சிறப்பு அழைப்பிதழ்களை நிகழ்வு வாரியாக வடிகட்டு",
    browseLabel: "சிறப்பு வடிவமைப்புகளை உலாவுக",
    railLabel:
      "சிறப்பு அழைப்பிதழ்கள். உலாவ இடது, வலது அம்புக் குறி விசைகளைப் பயன்படுத்தவும்.",
    previous: "முந்தைய வடிவமைப்பு",
    next: "அடுத்த வடிவமைப்பு",
    preview: "முன்னோட்டம்",
    designs: (count, occasion) =>
      `${count} ${
        {
          all: "",
          wedding: "திருமண ",
          engagement: "நிச்சயதார்த்த ",
          celebrations: "கொண்டாட்ட ",
        }[occasion]
      }வடிவமைப்புகள்`,
    position: (first, last, total) =>
      `${total} சிறப்பு வடிவமைப்புகளில் ${first}–${last}`,
    fullCollection: "முழுத் தொகுப்பு",
    noInvitations: "அழைப்பிதழ்கள் இல்லை",
    madeToBeYours: "உங்களுக்காகவே உருவானது.",
    endHint: "உங்கள் கொண்டாட்டத்திற்கு ஏற்றதைக் கண்டறியுங்கள்.",
    explore: "தொகுப்பைப் பாருங்கள்",
  },
};

const ml: SiteMessages = {
  languageLabel: "വെബ്സൈറ്റ് ഭാഷ",
  nav: {
    eInvitations: "ഇ-ക്ഷണക്കത്തുകൾ",
    printedCards: "അച്ചടിച്ച കാർഡുകൾ",
    videoInvites: "വീഡിയോ ക്ഷണങ്ങൾ",
    weddingWebsites: "വിവാഹ വെബ്സൈറ്റുകൾ",
  },
  announcement: {
    text: "ഓരോ ഡിസൈനും തമിഴ്, തെലുങ്ക്, കന്നഡ, മലയാളം, ഹിന്ദി, ഇംഗ്ലീഷ് ഭാഷകളിൽ പ്രിവ്യൂ ചെയ്യാം",
    browse: "ഡിസൈനുകൾ കാണുക",
  },
  occasions: {
    title: "ചടങ്ങ് അനുസരിച്ച് തിരഞ്ഞെടുക്കാം",
    subtitle: "നിങ്ങളുടെ കുടുംബത്തിലെ ഓരോ ആഘോഷത്തിനുമായി ഒരുക്കിയ ഡിസൈനുകൾ.",
    viewAll: "എല്ലാ ചടങ്ങുകളും",
    cards: {
      wedding: { name: "വിവാഹം", sub: "മുഹൂർത്തം & കല്യാണം" },
      engagement: { name: "വിവാഹ നിശ്ചയം", sub: "നിശ്ചയ ചടങ്ങ്" },
      birthday: { name: "ജന്മദിനം", sub: "ഒന്നാം പിറന്നാളും മറ്റും" },
      "baby-shower": { name: "ബേബി ഷവർ", sub: "വളകാപ്പ് & സീമന്തം" },
      housewarming: { name: "ഗൃഹപ്രവേശം", sub: "പാലുകാച്ചൽ" },
      "ear-piercing": { name: "കാതുകുത്ത്", sub: "കാതുകുത്ത് ചടങ്ങ്" },
      naming: { name: "പേരിടൽ ചടങ്ങ്", sub: "നാമകരണം & തൊട്ടിൽ" },
      "manjal-neerattu-vizha": {
        name: "ഋതുമതി ചടങ്ങ്",
        sub: "പ്രായപൂർത്തി ആഘോഷം",
      },
    },
  },
  featured: {
    title: "തിരഞ്ഞെടുത്ത ഡിസൈനുകൾ",
    subtitle: "നിങ്ങൾക്ക് ഇണങ്ങുന്ന ക്ഷണക്കത്ത് കണ്ടെത്തൂ.",
    seeAll: "എല്ലാം കാണുക",
    seeAllCount: (count) => ` (${count})`,
    tabs: {
      all: "എല്ലാം",
      wedding: "വിവാഹം",
      engagement: "വിവാഹ നിശ്ചയം",
      celebrations: "ആഘോഷങ്ങൾ",
    },
    tabsLabel: "തിരഞ്ഞെടുത്ത ക്ഷണക്കത്തുകൾ ചടങ്ങ് അനുസരിച്ച് ഫിൽട്ടർ ചെയ്യുക",
    browseLabel: "തിരഞ്ഞെടുത്ത ഡിസൈനുകൾ കാണുക",
    railLabel: "തിരഞ്ഞെടുത്ത ക്ഷണക്കത്തുകൾ. ഇടത്, വലത് ആരോ കീകൾ ഉപയോഗിച്ച് കാണാം.",
    previous: "മുമ്പത്തെ ഡിസൈൻ",
    next: "അടുത്ത ഡിസൈൻ",
    preview: "പ്രിവ്യൂ",
    designs: (count, occasion) =>
      `${count} ${
        {
          all: "",
          wedding: "വിവാഹ ",
          engagement: "നിശ്ചയ ",
          celebrations: "ആഘോഷ ",
        }[occasion]
      }ഡിസൈനുകൾ`,
    position: (first, last, total) => `${total} ഡിസൈനുകളിൽ ${first}–${last}`,
    fullCollection: "മുഴുവൻ ശേഖരം",
    noInvitations: "ക്ഷണക്കത്തുകൾ ലഭ്യമല്ല",
    madeToBeYours: "നിങ്ങൾക്കായി ഒരുക്കിയത്.",
    endHint: "നിങ്ങളുടെ ആഘോഷത്തിന് ചേർന്നത് കണ്ടെത്തൂ.",
    explore: "ശേഖരം കാണുക",
  },
};

const te: SiteMessages = {
  languageLabel: "వెబ్‌సైట్ భాష",
  nav: {
    eInvitations: "ఈ-ఆహ్వానాలు",
    printedCards: "ముద్రిత కార్డులు",
    videoInvites: "వీడియో ఆహ్వానాలు",
    weddingWebsites: "పెళ్లి వెబ్‌సైట్లు",
  },
  announcement: {
    text: "ప్రతి డిజైన్‌ను తమిళం, తెలుగు, కన్నడ, మలయాళం, హిందీ, ఇంగ్లీష్‌లో ప్రివ్యూ చేయవచ్చు",
    browse: "డిజైన్లు చూడండి",
  },
  occasions: {
    title: "సందర్భాన్ని బట్టి ఎంచుకోండి",
    subtitle: "మీ కుటుంబంలోని ప్రతి వేడుకకు ప్రత్యేకంగా రూపొందించిన డిజైన్లు.",
    viewAll: "అన్ని సందర్భాలు",
    cards: {
      wedding: { name: "పెళ్లి", sub: "ముహూర్తం & కళ్యాణం" },
      engagement: { name: "నిశ్చితార్థం", sub: "పెళ్లి నిశ్చయ వేడుక" },
      birthday: { name: "పుట్టినరోజు", sub: "మొదటి పుట్టినరోజు మరియు మరిన్ని" },
      "baby-shower": { name: "సీమంతం", sub: "గాజుల వేడుక & సీమంతం" },
      housewarming: { name: "గృహప్రవేశం", sub: "కొత్త ఇంటి వేడుక" },
      "ear-piercing": { name: "చెవులు కుట్టించడం", sub: "కర్ణవేధ వేడుక" },
      naming: { name: "నామకరణం", sub: "బారసాల & ఉయ్యాల" },
      "manjal-neerattu-vizha": {
        name: "పెద్దమనిషి వేడుక",
        sub: "యుక్తవయస్సు వేడుక",
      },
    },
  },
  featured: {
    title: "ప్రత్యేక డిజైన్లు",
    subtitle: "మీకు నచ్చే ఆహ్వానాన్ని కనుగొనండి.",
    seeAll: "అన్నీ చూడండి",
    seeAllCount: (count) => ` (${count})`,
    tabs: {
      all: "అన్నీ",
      wedding: "పెళ్లి",
      engagement: "నిశ్చితార్థం",
      celebrations: "వేడుకలు",
    },
    tabsLabel: "ప్రత్యేక ఆహ్వానాలను సందర్భం ప్రకారం ఫిల్టర్ చేయండి",
    browseLabel: "ప్రత్యేక డిజైన్లను చూడండి",
    railLabel: "ప్రత్యేక ఆహ్వానాలు. చూడటానికి ఎడమ, కుడి బాణం కీలను ఉపయోగించండి.",
    previous: "మునుపటి డిజైన్",
    next: "తదుపరి డిజైన్",
    preview: "ప్రివ్యూ",
    designs: (count, occasion) =>
      `${count} ${
        {
          all: "",
          wedding: "పెళ్లి ",
          engagement: "నిశ్చితార్థ ",
          celebrations: "వేడుక ",
        }[occasion]
      }డిజైన్లు`,
    position: (first, last, total) => `${total} ప్రత్యేక డిజైన్లలో ${first}–${last}`,
    fullCollection: "పూర్తి సేకరణ",
    noInvitations: "ఆహ్వానాలు అందుబాటులో లేవు",
    madeToBeYours: "మీ కోసమే రూపొందించబడింది.",
    endHint: "మీ వేడుకకు తగినదాన్ని ఎంచుకోండి.",
    explore: "సేకరణను చూడండి",
  },
};

const kn: SiteMessages = {
  languageLabel: "ವೆಬ್‌ಸೈಟ್ ಭಾಷೆ",
  nav: {
    eInvitations: "ಇ-ಆಮಂತ್ರಣಗಳು",
    printedCards: "ಮುದ್ರಿತ ಕಾರ್ಡ್‌ಗಳು",
    videoInvites: "ವೀಡಿಯೊ ಆಮಂತ್ರಣಗಳು",
    weddingWebsites: "ಮದುವೆ ವೆಬ್‌ಸೈಟ್‌ಗಳು",
  },
  announcement: {
    text: "ಪ್ರತಿ ವಿನ್ಯಾಸವನ್ನು ತಮಿಳು, ತೆಲುಗು, ಕನ್ನಡ, ಮಲಯಾಳಂ, ಹಿಂದಿ ಮತ್ತು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಪೂರ್ವವೀಕ್ಷಿಸಬಹುದು",
    browse: "ವಿನ್ಯಾಸಗಳನ್ನು ನೋಡಿ",
  },
  occasions: {
    title: "ಸಂದರ್ಭಕ್ಕೆ ಅನುಗುಣವಾಗಿ ಆಯ್ಕೆಮಾಡಿ",
    subtitle: "ನಿಮ್ಮ ಕುಟುಂಬದ ಪ್ರತಿಯೊಂದು ಸಂಭ್ರಮಕ್ಕಾಗಿ ರೂಪಿಸಿದ ವಿನ್ಯಾಸಗಳು.",
    viewAll: "ಎಲ್ಲಾ ಸಂದರ್ಭಗಳು",
    cards: {
      wedding: { name: "ಮದುವೆ", sub: "ಮುಹೂರ್ತ & ಕಲ್ಯಾಣ" },
      engagement: { name: "ನಿಶ್ಚಿತಾರ್ಥ", sub: "ಮದುವೆ ನಿಶ್ಚಯ ಸಮಾರಂಭ" },
      birthday: { name: "ಹುಟ್ಟುಹಬ್ಬ", sub: "ಮೊದಲ ಹುಟ್ಟುಹಬ್ಬ ಮತ್ತು ಇನ್ನಷ್ಟು" },
      "baby-shower": { name: "ಸೀಮಂತ", sub: "ಬಳೆ ತೊಡಿಸುವ ಶಾಸ್ತ್ರ" },
      housewarming: { name: "ಗೃಹಪ್ರವೇಶ", sub: "ಹೊಸ ಮನೆಯ ಸಂಭ್ರಮ" },
      "ear-piercing": { name: "ಕಿವಿ ಚುಚ್ಚುವ ಶಾಸ್ತ್ರ", sub: "ಕರ್ಣವೇಧ" },
      naming: { name: "ನಾಮಕರಣ", sub: "ತೊಟ್ಟಿಲು ಶಾಸ್ತ್ರ" },
      "manjal-neerattu-vizha": {
        name: "ಋತುಮತಿ ಶಾಸ್ತ್ರ",
        sub: "ಪ್ರೌಢಾವಸ್ಥೆಯ ಸಂಭ್ರಮ",
      },
    },
  },
  featured: {
    title: "ವಿಶೇಷ ವಿನ್ಯಾಸಗಳು",
    subtitle: "ನಿಮಗೆ ಹೊಂದುವ ಆಮಂತ್ರಣವನ್ನು ಹುಡುಕಿ.",
    seeAll: "ಎಲ್ಲವನ್ನೂ ನೋಡಿ",
    seeAllCount: (count) => ` (${count})`,
    tabs: {
      all: "ಎಲ್ಲಾ",
      wedding: "ಮದುವೆ",
      engagement: "ನಿಶ್ಚಿತಾರ್ಥ",
      celebrations: "ಸಂಭ್ರಮಗಳು",
    },
    tabsLabel: "ವಿಶೇಷ ಆಮಂತ್ರಣಗಳನ್ನು ಸಂದರ್ಭದ ಪ್ರಕಾರ ಫಿಲ್ಟರ್ ಮಾಡಿ",
    browseLabel: "ವಿಶೇಷ ವಿನ್ಯಾಸಗಳನ್ನು ನೋಡಿ",
    railLabel: "ವಿಶೇಷ ಆಮಂತ್ರಣಗಳು. ನೋಡಲು ಎಡ ಮತ್ತು ಬಲ ಬಾಣದ ಕೀಗಳನ್ನು ಬಳಸಿ.",
    previous: "ಹಿಂದಿನ ವಿನ್ಯಾಸ",
    next: "ಮುಂದಿನ ವಿನ್ಯಾಸ",
    preview: "ಪೂರ್ವವೀಕ್ಷಣೆ",
    designs: (count, occasion) =>
      `${count} ${
        {
          all: "",
          wedding: "ಮದುವೆ ",
          engagement: "ನಿಶ್ಚಿತಾರ್ಥ ",
          celebrations: "ಸಂಭ್ರಮದ ",
        }[occasion]
      }ವಿನ್ಯಾಸಗಳು`,
    position: (first, last, total) =>
      `${total} ವಿಶೇಷ ವಿನ್ಯಾಸಗಳಲ್ಲಿ ${first}–${last}`,
    fullCollection: "ಸಂಪೂರ್ಣ ಸಂಗ್ರಹ",
    noInvitations: "ಯಾವುದೇ ಆಮಂತ್ರಣಗಳು ಲಭ್ಯವಿಲ್ಲ",
    madeToBeYours: "ನಿಮಗಾಗಿಯೇ ರೂಪಿಸಲಾಗಿದೆ.",
    endHint: "ನಿಮ್ಮ ಸಂಭ್ರಮಕ್ಕೆ ಹೊಂದುವುದನ್ನು ಆರಿಸಿ.",
    explore: "ಸಂಗ್ರಹವನ್ನು ನೋಡಿ",
  },
};

const hi: SiteMessages = {
  languageLabel: "वेबसाइट की भाषा",
  nav: {
    eInvitations: "ई-निमंत्रण",
    printedCards: "प्रिंटेड कार्ड",
    videoInvites: "वीडियो निमंत्रण",
    weddingWebsites: "शादी की वेबसाइट",
  },
  announcement: {
    text: "हर डिज़ाइन का प्रीव्यू तमिल, तेलुगु, कन्नड़, मलयालम, हिंदी और अंग्रेज़ी में देखें",
    browse: "डिज़ाइन देखें",
  },
  occasions: {
    title: "अवसर के अनुसार चुनें",
    subtitle: "आपके परिवार के हर उत्सव के लिए बनाए गए डिज़ाइन।",
    viewAll: "सभी अवसर",
    cards: {
      wedding: { name: "शादी", sub: "मुहूर्त और विवाह" },
      engagement: { name: "सगाई", sub: "रोका और सगाई की रस्म" },
      birthday: { name: "जन्मदिन", sub: "पहला जन्मदिन और भी बहुत कुछ" },
      "baby-shower": { name: "गोद भराई", sub: "सीमंत संस्कार" },
      housewarming: { name: "गृह प्रवेश", sub: "नए घर की पूजा" },
      "ear-piercing": { name: "कर्णवेध", sub: "कान छिदवाने का संस्कार" },
      naming: { name: "नामकरण", sub: "शिशु का नाम रखने का संस्कार" },
      "manjal-neerattu-vizha": {
        name: "युवावस्था उत्सव",
        sub: "दक्षिण भारतीय परंपरा",
      },
    },
  },
  featured: {
    title: "चुनिंदा डिज़ाइन",
    subtitle: "ऐसा निमंत्रण चुनें जो आपके जैसा लगे।",
    seeAll: "सभी देखें",
    seeAllCount: (count) => ` (${count})`,
    tabs: {
      all: "सभी",
      wedding: "शादी",
      engagement: "सगाई",
      celebrations: "उत्सव",
    },
    tabsLabel: "चुनिंदा निमंत्रण अवसर के अनुसार फ़िल्टर करें",
    browseLabel: "चुनिंदा डिज़ाइन देखें",
    railLabel: "चुनिंदा निमंत्रण। देखने के लिए बाएँ और दाएँ तीर कुंजियों का उपयोग करें।",
    previous: "पिछला डिज़ाइन",
    next: "अगला डिज़ाइन",
    preview: "प्रीव्यू",
    designs: (count, occasion) =>
      `${count} ${
        {
          all: "",
          wedding: "शादी के ",
          engagement: "सगाई के ",
          celebrations: "उत्सव के ",
        }[occasion]
      }डिज़ाइन`,
    position: (first, last, total) =>
      `${total} चुनिंदा डिज़ाइनों में से ${first}–${last}`,
    fullCollection: "पूरा संग्रह",
    noInvitations: "कोई निमंत्रण उपलब्ध नहीं",
    madeToBeYours: "ख़ास आपके लिए।",
    endHint: "अपने उत्सव के लिए सही डिज़ाइन चुनें।",
    explore: "संग्रह देखें",
  },
};

const messages: Record<SiteLanguage, SiteMessages> = {
  en,
  ta,
  ml,
  te,
  kn,
  hi,
};

export function siteMessages(language: SiteLanguage): SiteMessages {
  return messages[language] || en;
}
