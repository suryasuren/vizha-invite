import test from "node:test";
import assert from "node:assert/strict";
import {
  invitationStore,
  createInvitation,
  wording,
  textSnapshot,
  CART_PREFIX,
} from "../../src/features/personalization/storage.js";
import initializeDocument from "../../src/features/studio/controller/studio-document.js";

const services = {};
initializeDocument({}, services);
const sample = {
  kicker: "Welcome",
  heading: "Birthday",
  people: ["Anika"],
  age: "1",
  date: "12.12.2027",
  time: "10:30",
  place: "Chennai",
  closing: "Join us",
  detailLabels: { date: "Date", time: "Time", place: "Venue" },
  typography: { family: "Example" },
};
function setup() {
  const data = new Map();
  const storage = {
    get length() {
      return data.size;
    },
    key: (i) => [...data.keys()][i],
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  return {
    data,
    storage,
    store: invitationStore(storage, services.VizhaStudio.validate),
  };
}
const fresh = () => createInvitation(1216, "ta", textSnapshot(sample));

test("cart commits independent snapshots, leaving later draft edits uncommitted", () => {
  const { store } = setup(),
    item = fresh();
  store.saveWorking(item);
  store.add(item);
  item.basic.people[0] = "Changed";
  store.saveWorking(item);
  assert.equal(store.item(item.id).basic.people[0], "Anika");
  assert.equal(store.working(item.id).basic.people[0], "Changed");
});
test("repeated saves update one item, and identical templates can be separate items", () => {
  const { store } = setup(),
    item = fresh(),
    second = fresh();
  store.add(item);
  item.basic.people[0] = "New name";
  store.add(item);
  store.add(second);
  assert.equal(store.list().length, 2);
  assert.equal(store.item(item.id).basic.people[0], "New name");
  assert.equal(store.item(second.id).basic.people[0], "Anika");
});
test("studio snapshots retain layout, text, pages and editor origin", () => {
  const { store } = setup(),
    item = fresh();
  store.add(item);
  item.origin = "studio";
  item.document = {
    version: 1,
    design: 1216,
    language: "ta",
    width: 600,
    height: 900,
    background: "#ff0000",
    layers: [
      {
        id: "name",
        type: "text",
        text: "Edited in studio",
        x: 22,
        y: 65,
        size: 42,
        color: "#123456",
      },
    ],
  };
  item.document.pages = [
    {
      ...item.document,
      pageId: "page-two",
      layers: [{ id: "second", type: "text", text: "Second page" }],
    },
  ];
  store.add(item);
  const saved = store.item(item.id);
  assert.equal(saved.origin, "studio");
  assert.equal(saved.document.layers[0].x, 22);
  assert.equal(saved.document.layers[0].text, "Edited in studio");
  assert.equal(saved.document.pages[0].layers[0].text, "Second page");
  assert.equal(store.list().length, 1);
});

test("video cart snapshots preserve their published template and wording", () => {
  const { store } = setup();
  const item = {
    version: 1,
    id: "e9cc3285-77b3-4f4b-9847-8e471dbf8599",
    design: 1000000,
    language: "en",
    origin: "video",
    videoId: "0435c56c-c3a0-46c2-868e-5c3d7d0fca7d",
    fields: { bride: "Asha", groom: "Ravi" },
    fontStyle: "template",
    updatedAt: 1,
  };
  store.add(item);
  assert.deepEqual(store.item(item.id).fields, item.fields);
  assert.equal(store.item(item.id).videoId, item.videoId);
  assert.throws(() =>
    store.add({ ...item, id: "bad-video", fields: { bride: 12 } }),
  );
});
test("stale editors cannot overwrite another tab’s cart changes", () => {
  const { store } = setup(),
    item = fresh();
  store.add(item);
  const first = store.item(item.id),
    second = store.item(item.id);
  first.basic.heading = "Latest";
  store.add(first);
  assert.throws(() => store.add(second), /another editor/);
  assert.equal(store.item(item.id).basic.heading, "Latest");
});
test("removed items cannot be silently resurrected by an old editor", () => {
  const { store } = setup(),
    item = fresh();
  store.add(item);
  store.remove(item.id);
  assert.throws(() => store.add(item), /removed/);
  assert.equal(store.list().length, 0);
});
test("quota errors leave the previous cart snapshot intact and do not claim success", () => {
  const { store, storage } = setup(),
    item = fresh();
  store.add(item);
  const revision = item.cartRevision;
  item.basic.heading = "Unsaved";
  storage.setItem = () => {
    throw Error("QuotaExceededError");
  };
  assert.throws(() => store.add(item), /could not be saved/);
  assert.equal(item.cartRevision, revision);
  assert.equal(store.item(item.id).basic.heading, "Birthday");
});
test("wording accepts all editable text but cannot overwrite artwork or typography", () => {
  const result = wording(sample, {
    people: ["<script>alert(1)</script>"],
    detailLabels: { date: "Day" },
    heading: "",
    background: "evil",
    typography: null,
  });
  assert.equal(result.heading, "");
  assert.equal(result.detailLabels.date, "Day");
  assert.equal(result.typography.family, "Example");
  assert.equal(result.background, undefined);
  assert.equal(sample.detailLabels.date, "Date");
  assert.equal(wording(sample, { people: ["one", "two"] }).people[0], "Anika");
});
test("invalid links and mismatched documents are rejected before rendering", () => {
  const { store, data } = setup(),
    item = fresh();
  assert.throws(() => store.working("../other"), /invalid/);
  item.origin = "studio";
  item.document = { version: 1, design: 1101, language: "ta", layers: [] };
  assert.throws(() => store.add(item), /could not be opened/);
  data.set(
    CART_PREFIX + item.id,
    JSON.stringify({ ...fresh(), id: "different" }),
  );
  assert.throws(() => store.item(item.id), /does not match/);
});
