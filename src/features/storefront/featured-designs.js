export function designsInLanguage(products, language) {
  if (!language) return products;
  return products.filter(
    (p) => p.language === language || p.images?.[language],
  );
}

export function coupleDesign(p) {
  return p.categories.some((c) =>
    ["wedding", "engagement", "reception"].includes(c),
  );
}

// Use the source labels: translated templates can rename the same layer.
export function coupleWording(p, names) {
  if (!names || !coupleDesign(p) || !p.templateDocument) return;
  const [groom, bride] = names;
  const values = {};
  const initials = names.map((name) =>
    name.match(/^[a-z]/i)?.[0].toUpperCase(),
  );
  for (const page of [p.templateDocument, ...p.templateDocument.pages]) {
    let hasGroom = false,
      hasBride = false;
    const monogram = new Map();
    for (const layer of page.layers) {
      if (layer.type !== "text" || layer.hidden) continue;
      const label = layer.label?.replace(/^\d+\s*·\s*/, "") || "";
      if (/^groom(?: name)?(?:$|\s*[|—·])/i.test(label)) {
        values[layer.id] = groom;
        hasGroom = true;
      } else if (/^bride(?: name)?(?:$|\s*[|—·])/i.test(label)) {
        values[layer.id] = bride;
        hasBride = true;
      } else if (/^[a-z] · (burgundy relief|live gold letter)$/i.test(label)) {
        const key = label[0];
        if (!monogram.has(key)) monogram.set(key, []);
        monogram.get(key).push(layer.id);
      } else if (/^english names\b/i.test(label)) {
        values[layer.id] = groom + " & " + bride;
      }
    }
    if (page === p.templateDocument && (!hasBride || !hasGroom)) return;
    // Layered Latin monograms repeat each letter for the foil and its shadow.
    if (monogram.size === 2) {
      [...monogram.values()].forEach((ids, i) => {
        for (const id of ids) values[id] = initials[i] || "";
      });
    }
  }
  return { templateValues: values };
}

// Give each occasion a place in the first row. Prefer multilingual designs
// and descriptive catalogue titles over product codes and test titles.
export function featuredOrder(products, occasion) {
  function rank(p) {
    if (/\btest\b/i.test(p.name)) return 3;
    if (p.languages?.length > 1) return 0;
    return p.name === p.code ? 2 : 1;
  }
  const sorted = [...products].sort((a, b) => rank(a) - rank(b));
  if (occasion !== "all") return sorted;
  const seen = new Set(),
    first = [],
    rest = [];
  for (const product of sorted) {
    const key = product.categories[0];
    (seen.has(key) ? rest : first).push(product);
    seen.add(key);
  }
  return first.concat(rest);
}
