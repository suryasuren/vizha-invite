import { compactStudio } from "../studio-viewport.js";
export default function initialize(scope, services) {
  services.VizhaTextStudio = function (api) {
    "use strict";

    const $ = (s) => scope.querySelector(s),
      esc = (s) =>
        String(s ?? "").replace(
          /[&<>"']/g,
          (c) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            })[c],
        );
    const languages = {
      en: "English",
      ta: "Tamil",
      te: "Telugu",
      kn: "Kannada",
      ml: "Malayalam",
      hi: "Hindi",
    };
    const fonts = {
      en: [
        "Playfair Display",
        "Cormorant Garamond",
        "Allura",
        "Manrope",
        "Bricolage Grotesque",
        "Capriola",
      ],
      ta: ["Noto Serif Tamil", "Arima", "Catamaran", "Noto Sans Tamil"],
      te: ["Noto Serif Telugu", "Noto Sans Telugu"],
      kn: ["Noto Serif Kannada", "Noto Sans Kannada"],
      ml: ["Noto Serif Malayalam", "Noto Sans Malayalam"],
      hi: ["Noto Serif Devanagari", "Noto Sans Devanagari"],
    };
    const occasions = [
      "Wedding",
      "Engagement",
      "Reception",
      "Birthday",
      "Baby shower",
      "Housewarming",
      "Naming ceremony",
      "Ear-piercing ceremony",
      "Manjal Neerattu Vizha",
    ];
    const wording = {
      en: {
        headings: [
          "Wedding invitation",
          "Engagement",
          "Wedding reception",
          "Happy birthday",
          "Baby shower",
          "Our new beginning",
          "Naming ceremony",
          "Ear-piercing ceremony",
          "Coming-of-age celebration",
        ],
        invite:
          "Together with our families, we warmly invite you to join our celebration.",
        closing: "Your presence will make our day special.",
        names: "[Names]",
        date: "[Date] · [Time]",
        venue: "[Venue]",
        blessing: "With love and blessings",
        welcome: "Welcome to our celebration",
        thanks: "Thank you for celebrating with us",
      },
      ta: {
        headings: [
          "திருமண அழைப்பிதழ்",
          "நிச்சயதார்த்தம்",
          "திருமண வரவேற்பு",
          "இனிய பிறந்தநாள்",
          "வளைகாப்பு",
          "புதுமனை புகுவிழா",
          "பெயர் சூட்டு விழா",
          "காதணி விழா",
          "மஞ்சள் நீராட்டு விழா",
        ],
        invite: "எங்கள் குடும்பத்தின் மகிழ்வான விழாவில் கலந்து கொள்ள அன்புடன் அழைக்கிறோம்.",
        closing: "தங்கள் வருகையால் விழாவைச் சிறப்பிக்க வேண்டுகிறோம்.",
        names: "[பெயர்கள்]",
        date: "[தேதி] · [நேரம்]",
        venue: "[இடம்]",
        blessing: "குடும்பத்தினரின் அன்புடன்",
        welcome: "அன்புடன் வரவேற்கிறோம்",
        thanks: "வருகை தந்தமைக்கு நன்றி",
      },
      te: {
        headings: [
          "వివాహ ఆహ్వానం",
          "నిశ్చితార్థం",
          "వివాహ విందు",
          "పుట్టినరోజు శుభాకాంక్షలు",
          "సీమంతం",
          "గృహప్రవేశం",
          "నామకరణం",
          "చెవులు కుట్టించే వేడుక",
          "పుష్పవతి వేడుక",
        ],
        invite: "మా కుటుంబ వేడుకకు విచ్చేసి ఆనందాన్ని పంచుకోవాలని సాదరంగా ఆహ్వానిస్తున్నాము.",
        closing: "మీ రాక మాకు ఎంతో ఆనందాన్ని ఇస్తుంది.",
        names: "[పేర్లు]",
        date: "[తేదీ] · [సమయం]",
        venue: "[వేదిక]",
        blessing: "కుటుంబ సభ్యుల ప్రేమతో",
        welcome: "సాదర స్వాగతం",
        thanks: "విచ్చేసినందుకు ధన్యవాదాలు",
      },
      kn: {
        headings: [
          "ವಿವಾಹ ಆಮಂತ್ರಣ",
          "ನಿಶ್ಚಿತಾರ್ಥ",
          "ವಿವಾಹ ಆರತಕ್ಷತೆ",
          "ಹುಟ್ಟುಹಬ್ಬದ ಶುಭಾಶಯಗಳು",
          "ಸೀಮಂತ",
          "ಗೃಹಪ್ರವೇಶ",
          "ನಾಮಕರಣ",
          "ಕಿವಿ ಚುಚ್ಚುವ ಸಮಾರಂಭ",
          "ಋತುಮತಿ ಸಮಾರಂಭ",
        ],
        invite: "ನಮ್ಮ ಕುಟುಂಬದ ಸಂಭ್ರಮದಲ್ಲಿ ಪಾಲ್ಗೊಳ್ಳಲು ನಿಮ್ಮನ್ನು ಪ್ರೀತಿಯಿಂದ ಆಹ್ವಾನಿಸುತ್ತೇವೆ.",
        closing: "ನಿಮ್ಮ ಆಗಮನ ನಮ್ಮ ಸಂತೋಷವನ್ನು ಹೆಚ್ಚಿಸುತ್ತದೆ.",
        names: "[ಹೆಸರುಗಳು]",
        date: "[ದಿನಾಂಕ] · [ಸಮಯ]",
        venue: "[ಸ್ಥಳ]",
        blessing: "ಕುಟುಂಬದವರ ಪ್ರೀತಿಯೊಂದಿಗೆ",
        welcome: "ಆತ್ಮೀಯ ಸ್ವಾಗತ",
        thanks: "ಆಗಮಿಸಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು",
      },
      ml: {
        headings: [
          "വിവാഹ ക്ഷണക്കത്ത്",
          "വിവാഹ നിശ്ചയം",
          "വിവാഹ സൽക്കാരം",
          "ജന്മദിനാശംസകൾ",
          "വളകാപ്പ്",
          "ഗൃഹപ്രവേശം",
          "നാമകരണം",
          "കാതുകുത്ത് ചടങ്ങ്",
          "തിരണ്ടുകല്യാണം",
        ],
        invite:
          "ഞങ്ങളുടെ കുടുംബത്തിലെ ഈ സന്തോഷവേളയിൽ പങ്കുചേരാൻ നിങ്ങളെ സ്നേഹപൂർവം ക്ഷണിക്കുന്നു.",
        closing: "നിങ്ങളുടെ സാന്നിധ്യം ഞങ്ങളുടെ സന്തോഷം വർധിപ്പിക്കും.",
        names: "[പേരുകൾ]",
        date: "[തീയതി] · [സമയം]",
        venue: "[സ്ഥലം]",
        blessing: "കുടുംബാംഗങ്ങളുടെ സ്നേഹത്തോടെ",
        welcome: "ഹൃദയം നിറഞ്ഞ സ്വാഗതം",
        thanks: "പങ്കെടുത്തതിന് നന്ദി",
      },
      hi: {
        headings: [
          "विवाह निमंत्रण",
          "सगाई समारोह",
          "विवाह स्वागत समारोह",
          "जन्मदिन की शुभकामनाएँ",
          "गोद भराई",
          "गृह प्रवेश",
          "नामकरण समारोह",
          "कर्णवेध संस्कार",
          "ऋतुकला समारोह",
        ],
        invite:
          "हमारे परिवार के इस शुभ अवसर पर सपरिवार पधारकर हमारी खुशियों में शामिल हों।",
        closing: "आपकी उपस्थिति हमारे उत्सव को विशेष बनाएगी।",
        names: "[नाम]",
        date: "[तारीख] · [समय]",
        venue: "[स्थान]",
        blessing: "परिवार के स्नेह और आशीर्वाद सहित",
        welcome: "हार्दिक स्वागत",
        thanks: "पधारने के लिए धन्यवाद",
      },
    };
    let shownLanguage = "",
      query = "",
      kind = "all",
      alignmentReference = "page";
    const host = $("#text-panel");
    host.innerHTML = `<div class="panel-intro"><h2>Text &amp; wording</h2><p>Start with a style. Edit every line.</p></div><div class="text-quick"><button type="button" data-text-quick="heading">Add a heading <span>+</span></button><button type="button" data-text-quick="subheading">Add a subheading <span>+</span></button><button type="button" data-text-quick="body">Add body text <span>+</span></button></div><label class="tool-field">Search text styles<input id="text-search" type="search" placeholder="Wedding, welcome, birthday…"></label><label class="tool-field">Show<select id="text-kind"><option value="all">All text styles</option><option value="pair">Font pairings</option><option value="body">Invitation bodies</option><option value="phrase">Headings & blessings</option></select></label><p id="text-languages" class="muted"></p><div id="text-language-links" class="text-language-links" aria-label="Jump to language"></div><div id="text-library"></div><p class="muted">Replace the bracketed details before sharing. You can edit every line separately.</p>`;
    const presets = (lang) => {
      const w = wording[lang];
      return [
        ...w.headings.map((title, i) => ({
          id: `${lang}-pair-${i}`,
          lang,
          kind: "pair",
          title,
          label: occasions[i],
          style: i % 3,
          lines: [title, i === 0 ? w.names : w.blessing],
        })),
        ...w.headings.map((title, i) => ({
          id: `${lang}-body-${i}`,
          lang,
          kind: "body",
          title,
          label: occasions[i],
          style: i % 3,
          lines: [title, w.invite, w.names, w.date, w.venue, w.closing],
        })),
        ...[w.blessing, w.welcome, w.thanks, ...w.headings].map((title, i) => ({
          id: `${lang}-phrase-${i}`,
          lang,
          kind: "phrase",
          title,
          label: ["Blessing", "Welcome", "Thank you", ...occasions][i],
          style: i % 3,
          lines: [title],
        })),
      ];
    };
    function family(lang, style, body = false) {
      const f = fonts[lang];
      return body
        ? lang === "en"
          ? "Manrope"
          : f.at(-1)
        : f[style % f.length];
    }
    function render(force = false) {
      const lang = api.getDoc()?.language || "en";
      if (!force && shownLanguage === lang) return;
      shownLanguage = lang;
      const visible = lang === "en" ? ["en"] : ["en", lang];
      $("#text-languages").textContent =
        visible.map((l) => languages[l]).join(" + ") + " styles";
      $("#text-language-links").innerHTML = visible
        .map(
          (code) =>
            `<button type="button" data-text-jump="${code}">${languages[code]}</button>`,
        )
        .join("");
      $("#text-library").innerHTML = visible
        .map((code) => {
          const found = presets(code).filter(
            (p) =>
              (kind === "all" || p.kind === kind) &&
              [p.title, p.label, p.kind, ...p.lines]
                .join(" ")
                .toLocaleLowerCase()
                .includes(query),
          );
          return `<section class="text-language-group" data-text-language="${code}"><h3>${languages[code]} <span>${found.length} styles</span></h3>${[
            "pair",
            "body",
            "phrase",
          ]
            .map((k) => {
              const items = found.filter((p) => p.kind === k);
              return items.length
                ? `<h4>${
                    {
                      pair: "Font pairings",
                      body: "Invitation bodies",
                      phrase: "Headings & blessings",
                    }[k]
                  }</h4><div class="text-preset-grid">${items
                    .map(
                      (p) =>
                        `<button type="button" class="text-preset" data-text-preset="${p.id}" aria-label="Add ${languages[code]} ${p.label} ${k === "pair" ? "font pairing" : k === "body" ? "invitation body" : "heading"}"><span class="text-preset-preview" lang="${code}" aria-hidden="true"><strong style="font-family:'${family(code, p.style)}';font-weight:${p.style === 0 ? 700 : 400}">${esc(p.lines[0])}</strong>${p.lines
                          .slice(1, p.kind === "body" ? 5 : 2)
                          .map(
                            (t) =>
                              `<small style="font-family:'${family(code, p.style, true)}'">${esc(t)}</small>`,
                          )
                          .join(
                            "",
                          )}</span><span class="text-preset-caption">${esc(p.label)} <span aria-hidden="true">+</span></span></button>`,
                    )
                    .join("")}</div>`
                : "";
            })
            .join(
              "",
            )}${!found.length ? '<p class="text-empty">No matching styles in this language.</p>' : ""}</section>`;
        })
        .join("");
    }
    $("#text-search").oninput = (e) => {
      query = e.target.value.trim().toLocaleLowerCase();
      render(true);
    };
    $("#text-kind").onchange = (e) => {
      kind = e.target.value;
      render(true);
    };
    function insert(p) {
      const d = api.getDoc();
      if (d.layers.length + p.lines.length > 150) {
        api.message(
          "This page supports up to 150 layers. Remove a layer before adding this text.",
        );
        return;
      }
      const width = Math.min(d.width * 0.82, 500),
        scale = width / 500,
        group = "";
      const layers = p.lines.map((text, i) => {
        const size =
            (p.quickSize ||
              (i === 0
                ? p.kind === "phrase"
                  ? 32
                  : 30
                : i === 2 && p.kind === "body"
                  ? 27
                  : 16)) * scale,
          weight = i === 0 && p.style === 0 ? 700 : 400;
        return {
          id: api.uid(),
          type: "text",
          label: `${p.label} · ${i === 0 ? "heading" : "line " + (i + 1)}`,
          text,
          font: family(p.lang, p.style, i > 0),
          size: Math.round(size * 100) / 100,
          weight,
          align: "center",
          leading: 1.65,
          tracking: 0,
          color: d.dark ? "#fff1d2" : "#681f35",
          opacity: 1,
          rotation: 0,
          italic: false,
          underline: false,
          x: (d.width - width) / 2,
          w: width,
          h: 0,
          group,
        };
      });
      const measure = document.createElement("div");
      measure.style.cssText =
        "position:fixed;left:-10000px;white-space:pre-wrap;overflow-wrap:anywhere;";
      scope.appendBody(measure);
      for (const l of layers) {
        Object.assign(measure.style, {
          width: width + "px",
          fontFamily: l.font,
          fontSize: l.size + "px",
          fontWeight: l.weight,
          lineHeight: l.leading,
        });
        measure.textContent = l.text;
        l.h = Math.ceil(measure.getBoundingClientRect().height) + 8 * scale;
      }
      measure.remove();
      const gap = 12 * scale,
        total = layers.reduce((n, l) => n + l.h, 0) + gap * (layers.length - 1);
      let y = Math.max(12, (d.height - total) / 2);
      for (const l of layers) {
        l.y = y;
        y += l.h + gap;
      }
      api.record();
      d.layers.push(...layers);
      api.setSelection([layers[0].id]);
      api.changed();
      if (compactStudio())
        scope.querySelector("[data-mobile=properties]")?.click();
      $("#properties [data-prop=text]")?.focus({
        preventScroll: true,
      });
      api.message("Text added. Select any line to edit its wording and style.");
    }
    scope.listen(host, "click", async (e) => {
      const b = e.target.closest("[data-text-preset],[data-text-quick]");
      if (!b) return;
      let p;
      if (b.dataset.textPreset) {
        p = presets(b.dataset.textPreset.split("-")[0]).find(
          (p) => p.id === b.dataset.textPreset,
        );
      } else {
        const lang = api.getDoc().language,
          w = wording[lang],
          type = b.dataset.textQuick;
        p = {
          lang,
          kind: "phrase",
          label: type,
          quickSize: {
            heading: 36,
            subheading: 24,
            body: 16,
          }[type],
          style: type === "heading" ? 0 : 1,
          lines: [
            type === "heading"
              ? w.headings[0]
              : type === "subheading"
                ? w.blessing
                : w.invite,
          ],
        };
      }
      if (!p) return;
      const targetDoc = api.getDoc();
      b.disabled = true;
      try {
        await Promise.all([
          document.fonts.load(
            `400 20px "${family(p.lang, p.style)}"`,
            p.lines.join(" "),
          ),
          document.fonts.load(
            `400 20px "${family(p.lang, p.style, true)}"`,
            p.lines.join(" "),
          ),
        ]);
        if (api.getDoc() !== targetDoc) return;
        insert(p);
      } catch {
        api.message("This font could not load. Please try again.", "error");
      } finally {
        b.disabled = false;
      }
    });
    function properties(panel) {
      const l = api.current();
      if (
        !l ||
        l.type !== "text" ||
        l.locked ||
        api.selectedLayers().length !== 1
      )
        return;
      const base = panel.querySelector(".property-group");
      base.classList.add("text-typography");
      const more = [...panel.querySelectorAll("details")].find(
        (n) => n.querySelector("summary")?.textContent === "More text options",
      );
      more.lastElementChild.prepend(panel.querySelector(".layer-name-label"));
      const familySelect = panel.querySelector('[data-prop="font"]'),
        lang = api.getDoc().language;
      const opt = (items) =>
        items
          .map(
            (f) =>
              `<option value="${esc(f)}"${f === l.font ? " selected" : ""}>${esc(f)}</option>`,
          )
          .join("");
      familySelect.innerHTML = `<optgroup label="English">${opt(fonts.en)}</optgroup>${lang !== "en" ? `<optgroup label="${languages[lang]}">${opt(fonts[lang])}</optgroup>` : ""}${api.getDoc().fonts?.length ? `<optgroup label="Your fonts">${opt(api.getDoc().fonts.map((f) => f.name))}</optgroup>` : ""}`;
      if (![...familySelect.options].some((o) => o.value === l.font))
        familySelect.add(new Option(l.font + " (current)", l.font, true, true));
      const heading = document.createElement("h3");
      heading.textContent = "Typography";
      familySelect.closest("label").before(heading);
      const weight = panel.querySelector('[data-prop="weight"]'),
        weightLabel = weight.closest("label");
      weightLabel.innerHTML =
        '<span>Font weight</span><select data-prop="weight">' +
        [
          [300, "Light"],
          [400, "Regular"],
          [500, "Medium"],
          [600, "Semibold"],
          [700, "Bold"],
          [800, "Extra bold"],
          [900, "Black"],
        ]
          .map(
            ([v, t]) =>
              `<option value="${v}"${v === l.weight ? " selected" : ""}>${t}</option>`,
          )
          .join("") +
        "</select>";
      familySelect.closest("label").after(weightLabel);
      const style = panel.querySelector(".format-buttons");
      style.insertAdjacentHTML(
        "beforeend",
        `<button type="button" data-text-action="strike" aria-label="Strikethrough" aria-pressed="${!!l.strike}"><s>S</s></button>`,
      );
      const paragraph = document.createElement("section");
      paragraph.className = "text-paragraph";
      paragraph.innerHTML = "<h3>Paragraph</h3>";
      style.after(paragraph);
      const align = panel.querySelector('[data-prop="align"]');
      if (![...align.options].some((o) => o.value === "justify"))
        align.add(new Option("Justify", "justify"));
      align.value = l.align;
      paragraph.append(align.closest("label"));
      paragraph.insertAdjacentHTML(
        "beforeend",
        `<div class="text-case-controls" role="group" aria-label="Letter case">${[
          ["none", "Aa", "Original case"],
          ["lowercase", "aa", "Lowercase"],
          ["uppercase", "AA", "Uppercase"],
          ["capitalize", "Ab", "Title case"],
        ]
          .map(
            ([v, t, label]) =>
              `<button type="button" data-text-case="${v}" aria-label="${label}" aria-pressed="${(l.textCase || "none") === v}">${t}</button>`,
          )
          .join(
            "",
          )}</div><p class="muted text-case-note">Case changes apply to English letters.</p>`,
      );
      paragraph.append(
        panel.querySelector('[data-prop="leading"]').closest(".property-row"),
      );
      paragraph.append(
        panel.querySelector('[data-prop="vertical"]').closest("label"),
      );
      const alignment = document.createElement("details");
      alignment.className = "studio-section text-align-section";
      alignment.open = true;
      alignment.innerHTML =
        "<summary>Align on the invitation</summary><div></div>";
      const inner = alignment.lastElementChild;
      inner.append(
        panel.querySelector("#align-reference").closest("label"),
        panel.querySelector(".align-grid"),
      );
      base.before(alignment);
      panel.querySelector("#align-reference").value = alignmentReference;
      const opacity = panel.querySelector('[data-prop="opacity"]'),
        blend = panel.querySelector("#blend-mode");
      const appearance = document.createElement("section");
      appearance.className = "property-group text-appearance";
      appearance.innerHTML = "<h3>Opacity & blending</h3>";
      appearance.append(opacity.closest("label"), blend.closest("label"));
      base.after(appearance);
      appearance.insertAdjacentHTML(
        "beforeend",
        `<label class="text-opacity-range">Opacity slider<input type="range" id="text-opacity-slider" min="0" max="100" value="${Math.round(l.opacity * 100)}"></label>`,
      );
      const path = document.createElement("details");
      path.className = "studio-section";
      path.innerHTML = `<summary>Text on a path</summary><div><label>Path<select data-prop="textPath">${[
        ["none", "Straight text"],
        ["arc", "Arch up"],
        ["arc-down", "Arch down"],
        ["circle", "Circle"],
        ["wave", "Wave"],
        ["rise", "Rise"],
      ]
        .map(
          ([v, t]) =>
            `<option value="${v}"${(l.textPath || "none") === v ? " selected" : ""}>${t}</option>`,
        )
        .join(
          "",
        )}</select></label><label>Curve<input type="range" data-prop="curve" min="-100" max="100" value="${l.curve ?? 40}"></label><p class="muted">Best for short headings. Curved text uses one line and the layer’s typography.</p></div>`;
      panel.append(path);
      for (const [key, label] of [
        ["size", "Font size · px"],
        ["tracking", "Letter spacing · px"],
        ["leading", "Line spacing · ratio"],
        ["x", "X · px"],
        ["y", "Y · px"],
        ["w", "Width · px"],
        ["h", "Height · px"],
      ]) {
        const field = panel.querySelector(`[data-prop="${key}"]`);
        const title = field?.closest("label")?.querySelector("span");
        if (title) title.textContent = label;
      }
      const size = panel.querySelector('[data-prop="size"]');
      size.id = "text-font-size";
      size.closest("label").htmlFor = size.id;
      const stepper = document.createElement("div");
      stepper.className = "font-size-stepper";
      size.before(stepper);
      stepper.innerHTML =
        '<button type="button" data-text-step="-1" aria-label="Decrease font size">−</button>';
      stepper.append(size);
      stepper.insertAdjacentHTML(
        "beforeend",
        '<button type="button" data-text-step="1" aria-label="Increase font size">+</button>',
      );
    }
    scope.listen(host, "click", (e) => {
      const code = e.target.closest("[data-text-jump]")?.dataset.textJump;
      if (!code) return;
      const heading = host.querySelector(`[data-text-language="${code}"] h3`);
      heading.tabIndex = -1;
      heading.scrollIntoView({
        block: "start",
      });
      heading.focus({
        preventScroll: true,
      });
    });
    scope.listen($("#properties"), "click", (e) => {
      const b = e.target.closest(
          "[data-text-action],[data-text-case],[data-text-step]",
        ),
        l = api.current();
      if (!b || !l || l.type !== "text" || l.locked) return;
      api.record();
      if (b.dataset.textAction === "strike") l.strike = !l.strike;
      if (b.dataset.textCase) l.textCase = b.dataset.textCase;
      if (b.dataset.textStep)
        l.size = Math.max(
          6,
          Math.min(960, l.size + Number(b.dataset.textStep)),
        );
      api.refresh();
      api.changed();
      const attr = b.dataset.textCase
        ? "data-text-case"
        : b.dataset.textStep
          ? "data-text-step"
          : "data-text-action";
      $("#properties")
        .querySelector(`[${attr}="${b.getAttribute(attr)}"]`)
        ?.focus({
          preventScroll: true,
        });
    });
    scope.listen($("#properties"), "change", (e) => {
      if (e.target.id === "align-reference")
        alignmentReference = e.target.value;
    });
    scope.listen($("#properties"), "input", (e) => {
      if (e.target.id === "text-opacity-slider") {
        const n = $("#properties [data-prop=opacity]");
        n.value = e.target.value;
        n.dispatchEvent(
          new Event("input", {
            bubbles: true,
          }),
        );
      }
      if (e.target.dataset.prop === "opacity" && $("#text-opacity-slider"))
        $("#text-opacity-slider").value = e.target.value;
    });
    scope.listen($("#properties"), "focusout", (e) => {
      if (e.target.id === "text-opacity-slider") {
        const n = $("#properties [data-prop=opacity]");
        if (n) delete n.dataset.recorded;
      }
    });
    return {
      render,
      properties,
    };
  };
}
