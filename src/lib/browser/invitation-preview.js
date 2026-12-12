import {
  isImportedTemplate,
  importedContent,
} from "../../features/personalization/imported-template.js";

export default function initialize(scope, services) {
  (() => {
    const languages = ["en", "ta", "te", "kn", "ml", "hi"];
    const headings = {
      naming: [
        "Naming ceremony",
        "பெயர் சூட்டு விழா",
        "నామకరణ వేడుక",
        "ನಾಮಕರಣ ಸಮಾರಂಭ",
        "നാമകരണ ചടങ്ങ്",
        "नामकरण समारोह",
      ],
      "ear-piercing": [
        "Ear-piercing ceremony",
        "காதணி விழா",
        "చెవులు కుట్టించే వేడుక",
        "ಕಿವಿ ಚುಚ್ಚುವ ಸಮಾರಂಭ",
        "കാതുകുത്ത് ചടങ്ങ്",
        "कर्णवेध संस्कार",
      ],
      "manjal-neerattu-vizha": [
        "Coming-of-age celebration",
        "மஞ்சள் நீராட்டு விழா",
        "పెద్దమనిషి పండుగ",
        "ಋತುಮತಿ ಸಮಾರಂಭ",
        "ഋതുമതി ആഘോഷം",
        "यौवनारंभ उत्सव",
      ],
      wedding: [
        "Wedding invitation",
        "திருமண அழைப்பிதழ்",
        "వివాహ ఆహ్వానం",
        "ವಿವಾಹ ಆಮಂತ್ರಣ",
        "വിവാഹ ക്ഷണം",
        "शुभ विवाह",
      ],
      engagement: [
        "Engagement invitation",
        "நிச்சயதார்த்த அழைப்பிதழ்",
        "నిశ్చితార్థ ఆహ్వానం",
        "ನಿಶ್ಚಿತಾರ್ಥ ಆಮಂತ್ರಣ",
        "വിവാഹനിശ്ചയ ക്ഷണം",
        "सगाई का निमंत्रण",
      ],
      reception: [
        "Wedding reception",
        "திருமண வரவேற்பு",
        "వివాహ విందు",
        "ವಿವಾಹ ಆರತಕ್ಷತೆ",
        "വിവാഹ സൽക്കാരം",
        "विवाह स्वागत समारोह",
      ],
      "baby-shower": [
        "Baby shower",
        "வளைகாப்பு விழா",
        "సీమంతం",
        "ಸೀಮಂತ",
        "വളകാപ്പ്",
        "गोद भराई",
      ],
      housewarming: [
        "Housewarming invitation",
        "புதுமனை புகுவிழா",
        "గృహప్రవేశ ఆహ్వానం",
        "ಗೃಹಪ್ರವೇಶ ಆಮಂತ್ರಣ",
        "ഗൃഹപ്രവേശന ക്ഷണം",
        "गृह प्रवेश का निमंत्रण",
      ],
      birthday: [
        "First birthday",
        "முதல் பிறந்தநாள்",
        "మొదటి పుట్టినరోజు",
        "ಮೊದಲ ಹುಟ್ಟುಹಬ್ಬ",
        "ഒന്നാം പിറന്നാൾ",
        "पहला जन्मदिन",
      ],
    };
    const names = {
      daniel: ["Daniel", "டேனியல்", "డానియేల్", "ಡೇನಿಯಲ್", "ഡാനിയേൽ", "डेनियल"],
      grace: ["Grace", "கிரேஸ்", "గ్రేస్", "ಗ್ರೇಸ್", "ഗ്രേസ്", "ग्रेस"],
      yusuf: ["Yusuf", "யூசுப்", "యూసుఫ్", "ಯೂಸುಫ್", "യൂസഫ്", "यूसुफ़"],
      amina: ["Amina", "அமீனா", "అమీనా", "ಅಮೀನಾ", "അമീന", "अमीना"],
      aarav: ["Aarav", "ஆரவ்", "ఆరవ్", "ಆರವ್", "ആരവ്", "आरव"],
      meera: ["Meera", "மீரா", "మీరా", "ಮೀರಾ", "മീര", "मीरा"],
      karthik: ["Karthik", "கார்த்திக்", "కార్తిక్", "ಕಾರ್ತಿಕ್", "കാർത്തിക്", "कार्तिक"],
      meena: ["Meena", "மீனா", "మీనా", "ಮೀನಾ", "മീന", "मीना"],
      arun: ["Arun", "அருண்", "అరుణ్", "ಅರುಣ್", "അരുൺ", "अरुण"],
      nila: ["Nila", "நிலா", "నిలా", "ನಿಲಾ", "നിലാ", "निला"],
      vignesh: ["Vignesh", "விக்னேஷ்", "విఘ్నేష్", "ವಿಘ್ನೇಶ್", "വിഘ്നേഷ്", "विघ्नेश"],
      divya: ["Divya", "திவ்யா", "దివ్య", "ದಿವ್ಯಾ", "ദിവ്യ", "दिव्या"],
      anika: ["Anika", "அனிகா", "అనికా", "ಅನಿಕಾ", "അനിക", "अनिका"],
      aadhav: ["Aadhav", "ஆதவ்", "ఆధవ్", "ಆಧವ್", "ആധവ്", "आधव"],
      arjun: ["Arjun", "அர்ஜுன்", "అర్జున్", "ಅರ್ಜುನ್", "അർജുൻ", "अर्जुन"],
      kavya: ["Kavya", "காவ்யா", "కావ్య", "ಕಾವ್ಯಾ", "കാവ്യ", "काव्या"],
      saravanan: [
        "Saravanan & family",
        "சரவணன் குடும்பத்தினர்",
        "శరవణన్ కుటుంబ సభ్యులు",
        "ಶರವಣನ್ ಮತ್ತು ಕುಟುಂಬ",
        "ശരവണനും കുടുംബവും",
        "सरवणन एवं परिवार",
      ],
    };
    const places = {
      chennai: ["Chennai", "சென்னை", "చెన్నై", "ಚೆನ್ನೈ", "ചെന്നൈ", "चेन्नई"],
      madurai: ["Madurai", "மதுரை", "మదురై", "ಮದುರೈ", "മധുരൈ", "मदुरै"],
      coimbatore: [
        "Coimbatore",
        "கோயம்புத்தூர்",
        "కోయంబత్తూరు",
        "ಕೊಯಮತ್ತೂರು",
        "കോയമ്പത്തൂർ",
        "कोयंबटूर",
      ],
      trichy: ["Trichy", "திருச்சி", "తిరుచ్చి", "ತಿರುಚಿ", "തിരുച്ചി", "तिरुच्चि"],
      salem: ["Salem", "சேலம்", "సేలం", "ಸೇಲಂ", "സേലം", "सेलम"],
      vijayawada: [
        "Vijayawada",
        "விஜயவாடா",
        "విజయవాడ",
        "ವಿಜಯವಾಡ",
        "വിജയവാഡ",
        "विजयवाड़ा",
      ],
      mysuru: ["Mysuru", "மைசூரு", "మైసూరు", "ಮೈಸೂರು", "മൈസൂരു", "मैसूरु"],
      kochi: ["Kochi", "கொச்சி", "కొచ్చి", "ಕೊಚ್ಚಿ", "കൊച്ചി", "कोच्चि"],
      jaipur: ["Jaipur", "ஜெய்ப்பூர்", "జైపూర్", "ಜೈಪುರ", "ജയ്പൂർ", "जयपुर"],
    };
    const birthdayClosing = [
      "Come celebrate with us",
      "எங்களுடன் கொண்டாட வாருங்கள்",
      "మాతో కలిసి జరుపుకోండి",
      "ನಮ್ಮೊಂದಿಗೆ ಸಂಭ್ರಮಿಸಿ",
      "ഞങ്ങളോടൊപ്പം ആഘോഷിക്കൂ",
      "हमारे साथ खुशियाँ मनाएँ",
    ];
    const familyLine = [
      "With the blessings of our families",
      "குடும்பத்தினரின் அன்புடன்",
      "మా కుటుంబాల ఆశీస్సులతో",
      "ನಮ್ಮ ಕುಟುಂಬಗಳ ಆಶೀರ್ವಾದದೊಂದಿಗೆ",
      "കുടുംബങ്ങളുടെ അനുഗ്രഹത്തോടെ",
      "परिवार के आशीर्वाद से",
    ];
    const invitationClosing = [
      "Your presence is our blessing",
      "தங்கள் வருகையை அன்புடன் எதிர்நோக்குகிறோம்",
      "మీ రాక కోసం ఆత్మీయంగా ఎదురుచూస్తున్నాము",
      "ನಿಮ್ಮ ಆಗಮನವನ್ನು ಪ್ರೀತಿಯಿಂದ ನಿರೀಕ್ಷಿಸುತ್ತೇವೆ",
      "നിങ്ങളുടെ സാന്നിധ്യം സ്നേഹപൂർവ്വം പ്രതീക്ഷിക്കുന്നു",
      "आपकी उपस्थिति की स्नेहपूर्वक प्रतीक्षा है",
    ];
    const detailLabels = {
      date: ["Date", "நாள்", "తేదీ", "ದಿನಾಂಕ", "തീയതി", "तिथि"],
      time: ["Time", "நேரம்", "సమయం", "ಸಮಯ", "സമയം", "समय"],
      place: ["Venue", "இடம்", "స్థలం", "ಸ್ಥಳ", "സ്ഥലം", "स्थान"],
    };
    const ceremonyTime = [
      "10:30 AM",
      "காலை 10:30",
      "ఉదయం 10:30",
      "ಬೆಳಿಗ್ಗೆ 10:30",
      "രാവിലെ 10:30",
      "सुबह 10:30",
    ];
    const writingArea = {
      top: 13,
      height: 65,
      left: 12,
      width: 76,
    };
    const designs = {
      1001: {
        names: ["aarav", "meera"],
        date: "12.12.2027",
        place: "chennai",
        theme: "floral",
      },
      1002: {
        names: ["karthik", "meena"],
        date: "12.12.2027",
        place: "madurai",
        theme: "royal",
        dark: true,
      },
      1003: {
        names: ["arun", "nila"],
        date: "12.12.2027",
        place: "chennai",
        theme: "heritage",
      },
      1004: {
        names: ["vignesh", "divya"],
        date: "18.11.2027",
        place: "chennai",
        theme: "floral",
      },
      1005: {
        names: ["anika"],
        date: "14.11.2027",
        theme: "playful",
        age: 1,
        place: "chennai",
      },
      1006: {
        names: ["arjun", "kavya"],
        date: "20.12.2027",
        place: "coimbatore",
        theme: "floral",
      },
      1007: {
        names: ["meena"],
        date: "24.10.2027",
        place: "trichy",
        theme: "floral",
      },
      1008: {
        names: ["saravanan"],
        date: "09.12.2027",
        place: "salem",
        theme: "heritage",
        top: 12,
        height: 59,
      },
      1009: {
        names: ["arjun", "kavya"],
        date: "12.12.2027",
        place: "vijayawada",
        theme: "floral",
      },
      1010: {
        names: ["arjun", "kavya"],
        date: "12.12.2027",
        place: "mysuru",
        theme: "heritage",
      },
      1011: {
        names: ["arun", "meera"],
        date: "12.12.2027",
        place: "kochi",
        theme: "heritage",
      },
      1012: {
        names: ["aarav", "meera"],
        date: "12.12.2027",
        place: "jaipur",
        theme: "floral",
      },
      1101: {
        names: ["arun", "nila"],
        date: "12.12.2027",
        place: "madurai",
        theme: "heritage",
      },
      1102: {
        names: ["arjun", "kavya"],
        date: "12.12.2027",
        place: "vijayawada",
        theme: "heritage",
      },
      1103: {
        names: ["arun", "meera"],
        date: "12.12.2027",
        place: "kochi",
        theme: "floral",
      },
      1104: {
        names: ["karthik", "meena"],
        date: "12.12.2027",
        place: "mysuru",
        theme: "heritage",
      },
      1105: {
        names: ["vignesh", "divya"],
        date: "18.11.2027",
        place: "chennai",
        theme: "royal",
      },
      1106: {
        names: ["aadhav"],
        date: "14.11.2027",
        place: "chennai",
        theme: "royal",
        age: 1,
      },
      1107: {
        names: ["anika"],
        date: "14.11.2027",
        place: "coimbatore",
        theme: "playful",
        age: 1,
      },
      1108: {
        names: ["aadhav"],
        date: "14.11.2027",
        place: "chennai",
        theme: "playful",
        age: 1,
      },
    };
    function content(product, language) {
      if (isImportedTemplate(product))
        return importedContent(product, language);
      const d = designs[product.id] || product.wording;
      if (!d) return null;
      const index = languages.indexOf(language);
      if (index < 0) return null;
      return {
        ...writingArea,
        ...d,
        language,
        typography: services.InvitationTypography.forDesign(
          product.id,
          language,
        ),
        kicker: familyLine[index],
        closing:
          product.categories[0] === "birthday"
            ? birthdayClosing[index]
            : invitationClosing[index],
        detailLabels: Object.fromEntries(
          Object.entries(detailLabels).map(([key, values]) => [
            key,
            values[index],
          ]),
        ),
        time: ceremonyTime[index],
        heading: headings[product.categories[0]][index],
        people: d.names.map((name) => names[name][index]),
        place: d.place ? places[d.place][index] : birthdayClosing[index],
        background:
          product.background || product.image.replace(/\.webp$/, "-airy.webp"),
      };
    }
    services.InvitationPreview = Object.freeze({
      languages,
      content,
    });
  })();
}
