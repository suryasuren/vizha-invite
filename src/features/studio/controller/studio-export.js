export default function initialize(scope, services) {
  services.VizhaStudioExport = (() => {
    const core = services.VizhaStudio,
      cache = new Map();
    const dataURL = (blob) =>
      new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(r.error);
        r.readAsDataURL(blob);
      });
    async function embedded(url) {
      if (url.startsWith("data:")) return url;
      if (!cache.has(url) && cache.size >= 48)
        cache.delete(cache.keys().next().value);
      if (!cache.has(url))
        cache.set(
          url,
          services.VizhaNetwork.blob(url)
            .then(dataURL)
            .catch((e) => {
              cache.delete(url);
              throw e;
            }),
        );
      return cache.get(url);
    }
    async function fontCSS(doc) {
      const css =
          (await services.VizhaNetwork.text("/assets/fonts.css")) +
          [...document.styleSheets]
            .flatMap((sheet) => {
              try {
                return [...sheet.cssRules]
                  .filter((rule) => rule.type === CSSRule.FONT_FACE_RULE)
                  .map((rule) => rule.cssText);
              } catch {
                return [];
              }
            })
            .join("\n"),
        families = new Set(
          doc.layers.filter((l) => l.type === "text").map((l) => l.font),
        );
      const allText = doc.layers
        .filter((l) => l.type === "text")
        .map((l) => l.text)
        .join(" ");
      for (const [range, font] of [
        [/[\u0B80-\u0BFF]/, "Noto Sans Tamil"],
        [/[\u0C00-\u0C7F]/, "Noto Sans Telugu"],
        [/[\u0C80-\u0CFF]/, "Noto Sans Kannada"],
        [/[\u0D00-\u0D7F]/, "Noto Sans Malayalam"],
        [/[\u0900-\u097F]/, "Noto Sans Devanagari"],
      ])
        if (range.test(allText)) families.add(font);
      const blocks = css.match(/@font-face\s*\{[^}]+\}/g) || [];
      const chosen = blocks.filter((b) =>
        [...families].some(
          (f) => b.includes("'" + f + "'") || b.includes('"' + f + '"'),
        ),
      );
      return (
        core.customFonts({
          ...doc,
          fonts: await Promise.all(
            (doc.fonts || []).map(async (font) => ({
              ...font,
              src: await embedded(font.src),
            })),
          ),
        }) +
        (
          await Promise.all(
            chosen.map(async (b) => {
              for (const m of b.matchAll(/url\(([^)]+)\)/g)) {
                const src = m[1].replace(/['"]/g, "");
                b = b.replace(
                  m[0],
                  `url("${await embedded(new URL(src, location.origin + "/assets/fonts.css").href)}")`,
                );
              }
              return b.replace(/font-display:[^;]+;/g, "");
            }),
          )
        ).join("\n")
      );
    }
    async function canvas(doc, scale = 2) {
      if (doc.width * doc.height * scale * scale > 24000000)
        throw Error(
          "Choose a smaller export size; this image exceeds 24 million pixels.",
        );
      const host = document.createElement("div");
      host.style.cssText = `position:fixed;left:-20000px;top:0;width:${doc.width}px;pointer-events:none`;
      host.innerHTML = core.markup(doc);
      scope.appendBody(host);
      try {
        const card = host.firstElementChild;
        card.style.width = doc.width + "px";
        card.style.height = doc.height + "px";
        await Promise.all(
          doc.layers
            .filter((l) => l.type === "text")
            .map((l) =>
              document.fonts.load(
                `${l.italic ? "italic" : "normal"} ${l.weight} ${l.size}px "${l.font}"`,
                l.text || "A",
              ),
            ),
        );
        await document.fonts.ready;
        await Promise.all(
          [...card.querySelectorAll("img")].map(async (img) => {
            img.src = await embedded(img.src);
            await img.decode();
          }),
        );
        const warnings = [];
        for (const l of doc.layers.filter((l) => !l.hidden)) {
          if (
            l.x < 0 ||
            l.y < 0 ||
            l.x + l.w > doc.width + 1 ||
            l.y + l.h > doc.height + 1
          )
            warnings.push(l.label + ": extends beyond the page.");
          const text = card.querySelector(
            `[data-layer="${l.id}"] .studio-text-content`,
          );
          if (text && text.scrollHeight > l.h - (l.padding || 0) * 2 + 3)
            warnings.push(l.label + ": wording extends beyond its text box.");
          if (
            l.photo &&
            l.sourceWidth &&
            (l.sourceWidth < l.w * scale || l.sourceHeight < l.h * scale)
          )
            warnings.push(
              l.label + ": photo may look soft at this output size.",
            );
        }
        const cloned = card.cloneNode(true),
          source = [card, ...card.querySelectorAll("*")],
          dest = [cloned, ...cloned.querySelectorAll("*")];
        for (let i = 0; i < source.length; i++) {
          const st = getComputedStyle(source[i]);
          for (const property of st) {
            if (property.startsWith("--")) continue;
            dest[i].style.setProperty(property, st.getPropertyValue(property));
          }
          dest[i].removeAttribute("tabindex");
          dest[i].removeAttribute("role");
          if (source[i].tagName === "IMG")
            dest[i].setAttribute("src", source[i].src);
          const bg = st.backgroundImage;
          if (bg && bg !== "none") {
            let next = bg;
            for (const m of bg.matchAll(/url\("?([^"\)]+)"?\)/g))
              next = next.replace(m[0], `url("${await embedded(m[1])}")`);
            dest[i].style.backgroundImage = next;
          }
        }
        cloned.style.margin = "0";
        cloned.style.transform = "none";
        cloned.style.width = doc.width + "px";
        cloned.style.height = doc.height + "px";
        cloned.style.containerType = "normal";
        const css = document.createElement("style");
        css.textContent = await fontCSS(doc);
        cloned.prepend(css);
        const html = new XMLSerializer().serializeToString(cloned),
          svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}"><foreignObject width="100%" height="100%">${html}</foreignObject></svg>`;
        const image = new Image();
        image.src =
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        await image.decode();
        const c = document.createElement("canvas");
        c.width = Math.round(doc.width * scale);
        c.height = Math.round(doc.height * scale);
        const ctx = c.getContext("2d", {
          willReadFrequently: true,
        });
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(image, 0, 0, c.width, c.height);
        ctx.getImageData(0, 0, 1, 1);
        return {
          canvas: c,
          warnings,
        };
      } finally {
        host.remove();
      }
    }
    return { canvas };
  })();
}
