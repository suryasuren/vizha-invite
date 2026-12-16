import test from "node:test";
import assert from "node:assert/strict";
import {
  coupleWording,
  designsInLanguage,
  featuredOrder,
} from "../../src/features/storefront/featured-designs.js";

const product = (name, category) => ({ name, categories: [category] });
const layer = (id, label) => ({ id, label, type: "text" });
test("Featured designs mix occasions without mutating catalogue order", () => {
  const testDesign = product("Sample Test PSD", "wedding");
  const wedding = product("Jasmine", "wedding");
  const multilingual = {
    ...product("Lotus", "wedding"),
    languages: ["ta", "en"],
  };
  const birthday = product("Rose", "birthday");
  const items = [testDesign, wedding, multilingual, birthday];
  assert.deepEqual(featuredOrder(items, "all"), [
    multilingual,
    birthday,
    wedding,
    testDesign,
  ]);
  assert.equal(items[0], testDesign);
});
test("Names follow layer labels, not the positions or the template language", () => {
  const design = {
    ...product("Jasmine", "wedding"),
    templateDocument: {
      layers: [
        layer("b", "Bride name | editable"),
        layer("g", "03 · Groom — sample"),
        layer("pair", "English names | editable"),
        layer("initial1", "N · live gold letter"),
        layer("initial2", "D · live gold letter"),
        layer("venue", "Venue name"),
      ],
      pages: [{ layers: [layer("second", "Bride name")] }],
    },
  };
  assert.deepEqual(coupleWording(design, ["Arjun", "Meera"]).templateValues, {
    g: "Arjun",
    b: "Meera",
    pair: "Arjun & Meera",
    second: "Meera",
    initial1: "A",
    initial2: "M",
  });
  assert.equal(
    coupleWording(design, ["அருண்", "நிலா"]).templateValues.g,
    "அருண்",
  );
  assert.equal(
    coupleWording({ ...design, categories: ["birthday"] }, ["Arjun", "Meera"]),
    undefined,
  );
  design.templateDocument.layers = [layer("b", "Bride name")];
  assert.equal(coupleWording(design, ["Arjun", "Meera"]), undefined);
});

test("Featured language counts and cards only include available artwork", () => {
  const tamil = { language: "ta" };
  const translated = { language: "ta", images: { en: "english.webp" } };
  const products = [tamil, translated];
  assert.deepEqual(designsInLanguage(products, "en"), [translated]);
  assert.deepEqual(designsInLanguage(products, "ta"), products);
  assert.deepEqual(designsInLanguage(products, "hi"), []);
  assert.deepEqual(designsInLanguage(products, ""), products);
});
