import assert from "node:assert/strict";
import test from "node:test";
import {
  invoiceDisposition,
  invoiceFilenameFromDisposition,
} from "../../src/lib/invoice-filename.js";

const number = "INV-35FWN-CG1B0-STE6R-BSVK9-NW4XI";
const suffix = `Vizha Invoice - ${number}.pdf`;
const download = (...items) =>
  invoiceFilenameFromDisposition(invoiceDisposition(items, number));

test("uses saved names in role order, ignoring relatives and sample labels", () => {
  const nameFields = [
    { label: "Groom father", text: "Raman" },
    { label: "Bride family label", text: "Family" },
    { label: "05 · Bride — மதுமிதா", text: "Meera" },
    { label: "Groom name | editable", text: "Arjun" },
  ];
  assert.equal(download({ nameFields }), `Arjun & Meera - ${suffix}`);
});

test("keeps a pair together and falls back to a design for missing names", () => {
  const item = {
    name: "Silk & Gold",
    nameFields: [{ label: "Bride", text: "Meera" }],
  };
  assert.equal(
    download(item, { nameFields: [{ label: "Groom", text: "Arjun" }] }),
    `Silk & Gold - ${suffix}`,
  );
  assert.equal(
    download(item, { people: ["Kiran", "Priya"] }),
    `Kiran & Priya - ${suffix}`,
  );
  assert.equal(
    download({ code: "VI-01-0001", people: ["Arun", " "] }),
    `VI-01-0001 - ${suffix}`,
  );
  assert.equal(download(), suffix);
});

test("preserves local scripts and removes unsafe filename and header characters", () => {
  const header = invoiceDisposition(
    [{ people: ["அருண்\r\n/..", "Nila\";\\:\u202e O'Neil"] }],
    number,
  );
  assert.match(header, /^[\x20-\x7e]+$/);
  assert.equal(
    invoiceFilenameFromDisposition(header),
    `அருண் & Nila O'Neil - ${suffix}`,
  );
  const longName = download({ people: ["மீ".repeat(100), "ஆ".repeat(100)] });
  assert.ok(Buffer.byteLength(longName) <= 255);
  assert.match(longName, /^(மீ)+ & ஆ+ - Vizha Invoice - INV-/);
  assert.ok(longName.endsWith(suffix));
});

test("accepts older filenames and safely handles invalid download headers", () => {
  const legacy = `Vizha-${number}.pdf`;
  const header = `attachment; filename="${legacy}"`;
  assert.equal(invoiceFilenameFromDisposition(header), legacy);
  assert.equal(
    invoiceFilenameFromDisposition(`${header}; filename*=UTF-8''%FF`),
    legacy,
  );
  for (const value of [
    null,
    `attachment; filename="../${legacy}"`,
    `attachment; filename="${legacy}.exe"`,
    `attachment; filename*=UTF-8''%2F${legacy}`,
  ])
    assert.equal(invoiceFilenameFromDisposition(value), null);
});
