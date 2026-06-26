"use strict";

// Locked canvas layer immovability (#190).
// Run with: `node tests/canvas-layer-lock.test.js`.

const assert = require("assert");
const setup = require("../app/episode-setup.js");
const style = require("../app/episode-style.js");
const layers = require("../app/canvas-layers.js");
const editor = require("../app/canvas-editor.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok ${name}`);
}

function sampleDoc() {
  const draft = setup.createDraft();
  draft.episodeName = "Founders Unfiltered #7";
  draft.sourceMode = "upload";
  draft.speakers = [
    Object.assign(setup.createSpeaker("Host"), { name: "Sam Rivera", fileName: "sam.mp4" }),
    Object.assign(setup.createSpeaker("Guest 1"), { name: "Dana Kim", fileName: "dana.mp4" }),
  ];
  const episode = setup.summarize(draft);
  const selection = style.createSelection();
  const applied = style.summarizeStyle(selection, episode.speakerCount);
  return editor.createFromStyle(applied, episode, selection);
}

test("createLayer seeds default layout per type", () => {
  const title = layers.createLayer("title", "t1");
  assert.deepStrictEqual(title.layout, layers.defaultLayoutFor("title"));
  assert.ok(layers.layoutsEqual(title.layout, layers.ensureLayout(title)));
});

test("locked layer cannot move itself in the stack", () => {
  const stack = layers.sampleLayers();
  const lockedIdx = stack.findIndex((layer) => layer.locked);
  assert.ok(lockedIdx >= 0);
  const moved = layers.moveLayer(stack, lockedIdx, -1);
  assert.deepStrictEqual(moved.map((layer) => layer.id), stack.map((layer) => layer.id));
});

test("neighbors cannot displace a locked layer", () => {
  const stack = [
    layers.createLayer("title", "top", { locked: true }),
    layers.createLayer("captions", "mid"),
    layers.createLayer("brand", "bottom"),
  ];
  const belowIdx = 1;
  assert.strictEqual(layers.canMoveLayer(stack, belowIdx, -1), false);
  const moved = layers.moveLayer(stack, belowIdx, -1);
  assert.deepStrictEqual(moved.map((layer) => layer.id), stack.map((layer) => layer.id));
});

test("updateLayerLayout is a no-op when the layer is locked", () => {
  const stack = [
    layers.createLayer("title", "l-title", { locked: true }),
    layers.createLayer("captions", "l-captions"),
  ];
  const before = layers.ensureLayout(stack[0]);
  const next = layers.updateLayerLayout(stack, "l-title", { x: 40, y: 40 });
  assert.deepStrictEqual(layers.ensureLayout(next[0]), before);
});

test("sanitizeLayerStack restores locked order and layout but allows visibility toggle", () => {
  const previous = [
    layers.createLayer("brand", "l-brand", { locked: true }),
    layers.createLayer("title", "l-title"),
    layers.createLayer("captions", "l-captions"),
  ];
  previous[0].layout = { x: 70, y: 70, w: 22, h: 18 };
  const tampered = [
    layers.createLayer("title", "l-title"),
    Object.assign({}, previous[0], { visible: false }),
    layers.createLayer("captions", "l-captions"),
  ];
  const restored = layers.sanitizeLayerStack(previous, tampered);
  assert.strictEqual(restored[0].id, "l-brand");
  assert.strictEqual(restored[0].visible, false);
  assert.deepStrictEqual(layers.ensureLayout(restored[0]), layers.ensureLayout(previous[0]));
  assert.strictEqual(restored[1].id, "l-title");
});

test("sanitizeLayerStack allows unlocking without keeping immovable constraints", () => {
  const previous = [
    layers.createLayer("title", "l-title", { locked: true }),
    layers.createLayer("captions", "l-captions"),
  ];
  const unlocked = [
    Object.assign({}, previous[0], { locked: false }),
    previous[1],
  ];
  const next = layers.sanitizeLayerStack(previous, unlocked);
  assert.strictEqual(next[0].locked, false);
});

test("addLayer inserts below the contiguous top locked block", () => {
  const stack = [
    layers.createLayer("brand", "l-brand", { locked: true }),
    layers.createLayer("title", "l-title", { locked: true }),
    layers.createLayer("captions", "l-captions"),
  ];
  const next = layers.addLayer(stack, "broll", "l-new");
  assert.strictEqual(next[0].id, "l-brand");
  assert.strictEqual(next[1].id, "l-title");
  assert.strictEqual(next[2].id, "l-new");
  assert.strictEqual(next[3].id, "l-captions");
});

test("editor updateLayers uses sanitizeLayerStack for locked layers", () => {
  let doc = sampleDoc();
  const brandIdx = doc.layers.findIndex((layer) => layer.type === "brand");
  doc.layers[brandIdx].layout = { x: 65, y: 65, w: 25, h: 20 };
  const brandId = doc.layers[brandIdx].id;
  const reordered = doc.layers.slice().reverse();
  doc = editor.updateLayers(doc, reordered);
  const brand = doc.layers.find((layer) => layer.id === brandId);
  assert.ok(brand.locked);
  assert.deepStrictEqual(layers.ensureLayout(brand), { x: 65, y: 65, w: 25, h: 20 });
  assert.strictEqual(doc.layers[brandIdx].id, brandId);
});

test("editor updateLayerLayout changes unlocked layers only", () => {
  let doc = sampleDoc();
  const title = doc.layers.find((layer) => layer.type === "title");
  doc = editor.updateLayerLayout(doc, title.id, { x: 20, y: 12 });
  const updated = doc.layers.find((layer) => layer.id === title.id);
  assert.strictEqual(updated.layout.x, 20);
  assert.strictEqual(updated.layout.y, 12);

  const locked = doc.layers.find((layer) => layer.locked);
  const lockedLayout = layers.ensureLayout(locked);
  doc = editor.updateLayerLayout(doc, locked.id, { x: 5, y: 5 });
  const stillLocked = doc.layers.find((layer) => layer.id === locked.id);
  assert.deepStrictEqual(layers.ensureLayout(stillLocked), lockedLayout);
});

test("unlock restores stack moves and layout edits", () => {
  let doc = sampleDoc();
  const title = doc.layers.find((layer) => layer.type === "title");
  let stack = doc.layers.slice();
  const titleIdx = stack.findIndex((layer) => layer.id === title.id);
  stack = layers.toggleLock(stack, titleIdx);
  doc = editor.updateLayers(doc, stack);
  assert.strictEqual(doc.layers[titleIdx].locked, true);

  stack = layers.toggleLock(doc.layers, titleIdx);
  doc = editor.updateLayers(doc, stack);
  assert.strictEqual(doc.layers[titleIdx].locked, false);

  doc = editor.updateLayerLayout(doc, title.id, { x: 18, y: 15 });
  const moved = layers.moveLayer(doc.layers, titleIdx, 1);
  doc = editor.updateLayers(doc, moved);
  assert.strictEqual(doc.layers[titleIdx + 1].id, title.id);
  assert.strictEqual(doc.layers[titleIdx + 1].layout.x, 18);
});

console.log(`\ncanvas layer lock: ${passed} assertions passed`);
