import assert from "node:assert/strict";
import { writeFile, mkdir } from "node:fs/promises";

// Pure data boundaries: no browser profile, user files or network access.
import initializeDocument, {
  clearDraftRecovery,
} from "../../src/features/studio/controller/studio-document.js";
import initializeQR from "../../src/features/studio/controller/studio-qr.js";
import qrcode from "../../src/features/studio/vendor/qrcode-generator.cjs";
const storage = new Map();
const context = {
  localStorage: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
};
Object.defineProperty(globalThis, "localStorage", {
  value: context.localStorage,
  configurable: true,
});
const services = { qrcode };
initializeDocument({}, services);
initializeQR({}, services);
const core = services.VizhaStudio,
  qr = services.VizhaQR,
  results = [];
const layer = (id = "a", extra = {}) => ({
  id,
  type: "text",
  text: "Family celebration",
  ...extra,
});
const document = (extra = {}) => ({
  version: 1,
  design: 1101,
  language: "ta",
  width: 600,
  height: 900,
  layers: [layer()],
  ...extra,
});
const plain = (x) => JSON.parse(JSON.stringify(x));
async function test(id, title, fn) {
  const start = Date.now();
  try {
    await fn();
    results.push({
      id,
      title,
      status: "passed",
      durationMs: Date.now() - start,
    });
  } catch (e) {
    results.push({
      id,
      title,
      status: "failed",
      error: e.stack,
      durationMs: Date.now() - start,
    });
  }
  console.log(`${results.at(-1).status.toUpperCase()} ${id} ${title}`);
}
for (const [name, value] of [
  ["null", null],
  ["array", []],
  ["missing version", { layers: [] }],
  ["future version", document({ version: 2 })],
  ["missing layers", { version: 1 }],
  [
    "too many layers",
    document({ layers: Array.from({ length: 151 }, (_, i) => layer("n" + i)) }),
  ],
])
  await test("DOC-" + name, "Reject " + name + " document", () =>
    assert.equal(core.validate(value), null),
  );
await test("DOC-EMPTY", "Allow an intentionally blank page", () =>
  assert.equal(core.validate(document({ layers: [] })).layers.length, 0),
);
await test("DOC-LIMIT", "Accept exactly 150 layers", () =>
  assert.equal(
    core.validate(
      document({
        layers: Array.from({ length: 150 }, (_, i) => layer("n" + i)),
      }),
    ).layers.length,
    150,
  ),
);
await test("DOC-DESIGN", "Reject a non-finite design identifier", () =>
  assert.equal(core.validate(document({ design: "invalid" })), null),
);
await test(
  "DOC-BOUNDS",
  "Clamp dimensions and transforms to safe supported ranges",
  () => {
    const d = core.validate(
      document({
        width: 999999,
        height: -10,
        layers: [
          layer("a", {
            x: Infinity,
            y: -999999,
            w: 0,
            h: Infinity,
            size: 99999,
            opacity: -1,
            rotation: 9999,
            leading: 9,
            tracking: -100,
          }),
        ],
      }),
    );
    assert.equal(d.width, 2400);
    assert.equal(d.height, 200);
    assert.equal(d.layers[0].x, 0);
    assert.equal(d.layers[0].y, -12800);
    assert.equal(d.layers[0].w, 10);
    assert.equal(d.layers[0].h, 50);
    assert.equal(d.layers[0].size, 960);
    assert.equal(d.layers[0].opacity, 0);
    assert.equal(d.layers[0].rotation, 360);
  },
);
await test(
  "DOC-TEXT",
  "Cap text/labels and discard inconsistent rich-text runs",
  () => {
    const l = core.validate(
      document({
        layers: [
          layer("a", {
            text: "x".repeat(2100),
            label: "y".repeat(100),
            runs: [{ text: "wrong" }],
          }),
        ],
      }),
    ).layers[0];
    assert.equal(l.text.length, 2000);
    assert.equal(l.label.length, 80);
    assert.equal(l.runs, null);
  },
);
await test(
  "DOC-MALFORMED",
  "Malformed optional fields never crash validation",
  () => {
    for (const extra of [
      { gradient: { type: "linear", colors: "bad" } },
      { layers: [layer("a", { runs: [null, 4, {}] })] },
      { fonts: [null, {}, 7] },
    ])
      assert.ok(core.validate(document(extra)));
  },
);
await test(
  "DOC-GRADIENT",
  "Require at least two valid gradient colours",
  () => {
    assert.equal(
      core.validate(
        document({ gradient: { type: "linear", colors: ["red", "#123456"] } }),
      ).gradient,
      null,
    );
    assert.equal(
      core.validate(
        document({
          gradient: {
            type: "linear",
            colors: ["#123456", "#abcdef"],
            angle: 999,
          },
        }),
      ).gradient.angle,
      360,
    );
  },
);
await test(
  "DOC-IDS",
  "Repair colliding layer IDs including generated replacement names",
  () => {
    const d = core.validate(
      document({ layers: [layer("layer-2-copy"), layer("a"), layer("a")] }),
    );
    assert.equal(new Set(d.layers.map((l) => l.id)).size, 3);
  },
);
await test(
  "DOC-MISSING-IDS",
  "Missing and non-string imported IDs become usable unique layer IDs",
  () => {
    const d = core.validate(
      document({
        layers: [
          layer("a", { id: undefined }),
          layer("a", { id: null }),
          layer("a", { id: 42 }),
        ],
      }),
    );
    assert.ok(
      d.layers.every((l) => typeof l.id === "string" && l.id.length > 0),
    );
    assert.equal(new Set(d.layers.map((l) => l.id)).size, 3);
  },
);
await test(
  "DOC-PAGE-IDS",
  "Repair colliding page IDs including generated replacement names",
  () => {
    const d = core.validate(
      document({
        pageId: "page-1",
        pages: [
          document({ pageId: "page-1" }),
          document({ pageId: "page-2" }),
          document({ pageId: "page-2" }),
        ],
      }),
    );
    assert.equal(new Set([d, ...d.pages].map((p) => p.pageId)).size, 4);
  },
);
await test("DOC-PAGES", "Limit pages to 12 and drop nested page trees", () => {
  const d = core.validate(
    document({
      pages: Array.from({ length: 14 }, () =>
        document({ pages: [document()] }),
      ),
    }),
  );
  assert.equal(d.pages.length, 11);
  assert.ok(d.pages.every((p) => p.pages.length === 0));
});
for (const src of [
  "javascript:alert(1)",
  "https://example.com/a.png",
  "file:///private/a.png",
  "data:text/html,a",
])
  await test(
    "IMAGE-" + src.split(":")[0],
    "Reject unsupported image source " + src,
    () =>
      assert.equal(
        core.validate(document({ layers: [{ id: "i", type: "image", src }] }))
          .layers.length,
        0,
      ),
  );
await test(
  "DOC-SAFE-TEXT",
  "Render HTML-looking wording and labels as text",
  () => {
    const html = core.markup(
      core.validate(
        document({
          layers: [
            layer("a", {
              text: "<img src=x onerror=alert(1)>",
              label: '" onclick="alert(1)',
            }),
          ],
        }),
      ),
      true,
    );
    assert.ok(html.includes("&lt;img"));
    assert.ok(!html.includes("<img src=x"));
    assert.equal((html.match(/class="invitation-watermark"/g) || []).length, 1);
  },
);
await test(
  "DOC-DISPLAY-RESOLUTION",
  "Display images adapt to zoom while export and saved sources retain originals",
  () => {
    const source = "/assets/invitations/example/background.webp";
    const d = core.validate(
      document({
        layers: [{ id: "art", type: "image", src: source, w: 600, h: 900 }],
      }),
    );
    const before = JSON.stringify(d);
    const preview = core.markup(d, true, { displayScale: 0.5 });
    const zoomed = core.markup(d, true, { displayScale: 2 });
    const exported = core.markup(d);
    assert.match(preview, /srcset=/);
    assert.match(preview, /sizes="300px"/);
    assert.match(zoomed, /sizes="1200px"/);
    assert.ok(exported.includes(`src="${source}"`));
    assert.ok(!exported.includes("srcset="));
    assert.equal(JSON.stringify(d), before);
  },
);
await test(
  "DOC-WATERMARK",
  "Every document renders exactly one fixed watermark outside its layers",
  () => {
    for (const dark of [true, false]) {
      const d = core.validate(document({ dark, layers: [] }));
      assert.equal(
        (core.markup(d).match(/class="invitation-watermark"/g) || []).length,
        1,
      );
      assert.equal(d.layers.length, 0);
    }
  },
);
await test(
  "DOC-QR",
  "QR imports enforce opacity, square proportions and minimum size",
  () => {
    const l = core.validate(
      document({
        layers: [
          {
            id: "q",
            type: "image",
            src: "data:image/png;base64,AA==",
            qr: { kind: "text", value: "hi" },
            w: 50,
            h: 200,
            opacity: 0.1,
          },
        ],
      }),
    ).layers[0];
    assert.equal(l.w, 160);
    assert.equal(l.h, 160);
    assert.equal(l.opacity, 1);
    assert.equal(l.aspectLocked, true);
  },
);
await test(
  "DOC-FONTS",
  "Reject unsafe/oversized custom font data and cap font count",
  () => {
    const fonts = [
      { name: "bad';}", src: "data:font/woff;base64,AA==" },
      { name: "Remote", src: "https://example.com/f.woff" },
      ...Array.from({ length: 9 }, (_, i) => ({
        name: "Font " + i,
        src: "data:font/woff2;base64,AA==",
      })),
    ];
    assert.equal(core.validate(document({ fonts })).fonts.length, 8);
    const five = core.validate(document({ fonts: fonts.slice(2, 7) }));
    assert.equal(five.fonts.length, 5);
    assert.equal(
      core.validate(JSON.parse(JSON.stringify(five))).fonts.length,
      5,
    );
  },
);
await test(
  "DOC-STORAGE",
  "Save/read keeps design and language isolated",
  () => {
    const d = core.validate(document());
    assert.equal(core.save(d), true);
    assert.deepEqual(plain(core.read(1101, "ta")), plain(d));
    assert.equal(core.read(1101, "en"), null);
    assert.equal(core.read(1002, "ta"), null);
  },
);
await test(
  "DOC-CORRUPT",
  "Reading corrupt storage returns null without altering raw data",
  () => {
    storage.set(core.key(1101, "ta"), "{broken");
    assert.equal(core.read(1101, "ta"), null);
    assert.equal(storage.get(core.key(1101, "ta")), "{broken");
  },
);
await test("DOC-QUOTA", "A storage exception returns a save failure", () => {
  const original = context.localStorage.setItem;
  context.localStorage.setItem = () => {
    throw Error("quota");
  };
  try {
    assert.equal(core.save(document()), false);
  } finally {
    context.localStorage.setItem = original;
  }
});
await test(
  "DOC-ROUTE-RECOVERY",
  "Failed saves survive controller remounts and can be cleared",
  () => {
    clearDraftRecovery();
    const original = context.localStorage.setItem;
    const draft = core.validate(
      document({ layers: [layer("a", { text: "Unsaved route recovery" })] }),
    );
    context.localStorage.setItem = () => {
      throw Error("quota");
    };
    try {
      assert.equal(core.save(draft), false);
      const remounted = {};
      initializeDocument({}, remounted);
      assert.equal(
        remounted.VizhaStudio.read(1101, "ta").layers[0].text,
        "Unsaved route recovery",
      );
      clearDraftRecovery();
      assert.equal(remounted.VizhaStudio.read(1101, "ta"), null);
    } finally {
      context.localStorage.setItem = original;
    }
  },
);
const valid = [
  ["link", { value: "example.com/rsvp" }, "https://example.com/rsvp"],
  [
    "venue",
    { value: "Bhavani, Erode" },
    "https://www.google.com/maps/search/?api=1&query=Bhavani%2C%20Erode",
  ],
  [
    "whatsapp",
    { value: "+91 98765 43210", extra: "Hi & welcome" },
    "https://wa.me/919876543210?text=Hi%20%26%20welcome",
  ],
  ["phone", { value: "+91 98765 43210" }, "tel:+919876543210"],
  [
    "email",
    { value: "family@example.com", extra: "Our celebration" },
    "mailto:family@example.com?subject=Our%20celebration",
  ],
  ["text", { value: "தமிழ் 🎉 & family" }, "தமிழ் 🎉 & family"],
  [
    "upi",
    { value: "family@bank", name: "Family", amount: "10.50" },
    "upi://pay?pa=family%40bank&pn=Family&cu=INR&am=10.50",
  ],
];
for (const [kind, input, expected] of valid)
  await test(
    "QR-VALID-" + kind,
    "Encode " + kind + " destination accurately",
    () => assert.equal(qr.payload({ kind, ...input }), expected),
  );
await test(
  "QR-CONTACT",
  "vCard escapes names and preserves phone/email",
  () => {
    const s = qr.payload({
      kind: "contact",
      value: "+919876543210",
      name: "Family; One\nTwo",
      extra: "a@example.com",
    });
    assert.ok(s.includes("FN:Family\\; One\\nTwo"));
    assert.ok(s.includes("EMAIL:a@example.com"));
  },
);
await test(
  "QR-CALENDAR",
  "Calendar preserves UTC dates and escaped title",
  () => {
    const s = qr.payload({
      kind: "calendar",
      value: "2027-01-01T10:00:00Z",
      extra: "2027-01-01T11:00:00Z",
      name: "Ceremony, reception",
    });
    assert.ok(s.includes("DTSTART:20270101T100000Z"));
    assert.ok(s.includes("SUMMARY:Ceremony\\, reception"));
  },
);
const invalid = [
  ["empty", { kind: "text", value: "" }],
  ["unsafe link", { kind: "link", value: "javascript:alert(1)" }],
  ["credential link", { kind: "link", value: "https://user:pass@example.com" }],
  ["invalid host", { kind: "link", value: "localhost" }],
  ["short phone", { kind: "phone", value: "123" }],
  ["zero phone", { kind: "whatsapp", value: "0000000000" }],
  ["invalid email", { kind: "email", value: "x@y" }],
  ["missing contact name", { kind: "contact", value: "+919876543210" }],
  [
    "missing event title",
    { kind: "calendar", value: "2027-01-01", extra: "2027-01-02" },
  ],
  [
    "reversed calendar",
    {
      kind: "calendar",
      name: "Event",
      value: "2027-01-02",
      extra: "2027-01-01",
    },
  ],
  [
    "invalid date",
    { kind: "calendar", name: "Event", value: "bad", extra: "2027-01-02" },
  ],
  ["invalid UPI", { kind: "upi", value: "not-a-vpa", name: "Family" }],
  ["missing UPI recipient", { kind: "upi", value: "family@bank" }],
  [
    "negative UPI",
    { kind: "upi", value: "family@bank", name: "Family", amount: "-1" },
  ],
  [
    "zero UPI",
    { kind: "upi", value: "family@bank", name: "Family", amount: "0" },
  ],
  [
    "precision UPI",
    { kind: "upi", value: "family@bank", name: "Family", amount: "1.001" },
  ],
  ["too many bytes", { kind: "text", value: "அ".repeat(234) }],
  ["over length", { kind: "text", value: "x".repeat(701) }],
];
for (const [name, input] of invalid)
  await test("QR-INVALID-" + name, "Reject " + name, () =>
    assert.throws(() => qr.payload(input)),
  );
await test("QR-BOUNDARY", "Accept exactly 700 UTF-8 bytes", () =>
  assert.equal(
    qr.payload({ kind: "text", value: "x".repeat(700) }).length,
    700,
  ),
);
await test("QR-CONTRAST", "Reject unreadable light foreground", () =>
  assert.throws(
    () => qr.generate({ kind: "text", value: "hello", color: "#ffffff" }),
    /darker/,
  ),
);
await test("QR-MARGIN", "Generated QR has a white four-module margin", () => {
  const g = qr.generate({ kind: "text", value: "hello" }),
    svg = decodeURIComponent(g.src.split(",")[1]);
  assert.ok(svg.includes(`viewBox="0 0 ${g.modules + 8} ${g.modules + 8}"`));
  assert.ok(svg.includes('fill="#ffffff"'));
});
await mkdir("performance-results", { recursive: true });
await writeFile(
  "performance-results/studio-domain.json",
  JSON.stringify({ results }, null, 2),
);
if (results.some((r) => r.status === "failed")) process.exitCode = 1;
