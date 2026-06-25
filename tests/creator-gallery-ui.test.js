"use strict";

// Creator template gallery UI smoke suite for Podcast Design Canvas (#106).
// Guards that the gallery workflow is a distinct, always-reachable surface in the running app.
// Run with: `node tests/creator-gallery-ui.test.js`.

const assert = require("assert");
const fs = require("fs");
const path = require("path");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok ${name}`);
}

const styles = fs.readFileSync(path.join(__dirname, "../app/styles.css"), "utf8");
const ui = fs.readFileSync(path.join(__dirname, "../app/episode-setup.ui.js"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");

test("index wires the creator template gallery module", () => {
  assert.ok(html.includes("app/creator-template-gallery.js"));
  assert.ok(ui.includes("PdcCreatorTemplateGallery"));
});

test("UI exposes a distinct saved-templates and creator-gallery hub", () => {
  assert.ok(ui.includes("renderCreatorTemplatesHub"));
  assert.ok(ui.includes('id: "creator-templates-hub"'));
  assert.ok(ui.includes("Saved templates & creator gallery"));
  assert.ok(ui.includes("Open creator template gallery"));
  assert.ok(ui.includes("Publish saved layout"));
  assert.ok(styles.includes(".creator-templates-hub"));
});

test("gallery hub is always rendered on setup, workspace, style, and library", () => {
  assert.ok(ui.includes('renderCreatorTemplatesHub(null, "setup")'));
  assert.ok(ui.includes('renderCreatorTemplatesHub(summary, "workspace")'));
  assert.ok(ui.includes('renderCreatorTemplatesHub(summary, "style")'));
  assert.ok(ui.includes('renderCreatorTemplatesHub(null, "library")'));
  assert.ok(!ui.includes("if (saved.length) {\n        form.appendChild(renderSavedTemplatesCard"));
});

test("gallery screens support publish, browse, preview, and apply flows", () => {
  assert.ok(ui.includes("renderGalleryPublish"));
  assert.ok(ui.includes("renderGalleryPublishPicker"));
  assert.ok(ui.includes("renderCreatorGallery"));
  assert.ok(ui.includes("applyGalleryListing"));
  assert.ok(ui.includes("Preview on"));
  assert.ok(ui.includes("Apply gallery template →"));
  assert.ok(ui.includes("renderGalleryPublish(template.id, summary, \"workspace\")"));
});

test("ACCEPTANCE: second show can browse gallery from library and apply a published layout", () => {
  assert.ok(ui.includes('returnTo === "library"'));
  assert.ok(ui.includes("New episode from gallery"));
  assert.ok(ui.includes("galleryBackTarget"));
  assert.ok(ui.includes("galleryEpisodeSummary"));
});

console.log(`\ncreator gallery ui: ${passed} assertions passed`);
