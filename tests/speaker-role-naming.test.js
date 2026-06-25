"use strict";

// Speaker role naming smoke suite for Podcast Design Canvas (#135).
// Guards automatic Host / Guest bucket assignment when adding or removing speaker
// sources during episode import. Run with: `node tests/speaker-role-naming.test.js`.

const assert = require("assert");
const setup = require("../app/episode-setup.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok ${name}`);
}

function roles(speakers) {
  return speakers.map((speaker) => speaker.role);
}

function assertUniqueRoles(speakers) {
  const seen = new Set();
  roles(speakers).forEach((role) => {
    assert.ok(role, "expected every speaker to have a role");
    assert.ok(!seen.has(role), `duplicate role ${role}`);
    seen.add(role);
  });
}

test("a fresh draft starts with unique Host / Guest 1 / Guest 2 roles", () => {
  const draft = setup.createDraft();
  assert.deepStrictEqual(roles(draft.speakers), ["Host", "Guest 1", "Guest 2"]);
  assertUniqueRoles(draft.speakers);
});

test("nextAvailableSpeakerRole assigns Guest 3 after the default trio", () => {
  const draft = setup.createDraft();
  assert.strictEqual(setup.nextAvailableSpeakerRole(draft.speakers), "Guest 3");
});

test("addSpeaker appends Guest 3 after Host, Guest 1, and Guest 2", () => {
  let speakers = setup.createDraft().speakers;
  speakers = setup.addSpeaker(speakers);
  assert.strictEqual(speakers.length, 4);
  assert.deepStrictEqual(roles(speakers), ["Host", "Guest 1", "Guest 2", "Guest 3"]);
  assertUniqueRoles(speakers);
});

test("adding after removing Guest 1 reuses the Guest 1 bucket", () => {
  let speakers = setup.createDraft().speakers;
  speakers = setup.removeSpeaker(speakers, 1);
  assert.deepStrictEqual(roles(speakers), ["Host", "Guest 2"]);
  speakers = setup.addSpeaker(speakers);
  assert.deepStrictEqual(roles(speakers), ["Host", "Guest 2", "Guest 1"]);
  assertUniqueRoles(speakers);
});

test("adding after removing Guest 2 reuses the Guest 2 bucket", () => {
  let speakers = setup.createDraft().speakers;
  speakers = setup.removeSpeaker(speakers, 2);
  assert.deepStrictEqual(roles(speakers), ["Host", "Guest 1"]);
  speakers = setup.addSpeaker(speakers);
  assert.deepStrictEqual(roles(speakers), ["Host", "Guest 1", "Guest 2"]);
  assertUniqueRoles(speakers);
});

test("removeSpeaker keeps at least one source", () => {
  let speakers = setup.createDraft().speakers;
  speakers = setup.removeSpeaker(speakers, 0);
  speakers = setup.removeSpeaker(speakers, 0);
  assert.strictEqual(speakers.length, 1);
  assert.strictEqual(speakers[0].role, "Guest 2");
  speakers = setup.removeSpeaker(speakers, 0);
  assert.strictEqual(speakers.length, 1);
});

test("mixed add/remove cycles keep every role unique", () => {
  let speakers = setup.createDraft().speakers;
  speakers = setup.removeSpeaker(speakers, 1);
  speakers = setup.addSpeaker(speakers);
  speakers = setup.addSpeaker(speakers);
  speakers = setup.removeSpeaker(speakers, 0);
  speakers = setup.addSpeaker(speakers);
  assertUniqueRoles(speakers);
  assert.strictEqual(speakers.length, 4);
});

test("ACCEPTANCE: episode import add/remove flow never creates duplicate role labels", () => {
  let speakers = setup.createDraft().speakers;
  assertUniqueRoles(speakers);

  speakers = setup.addSpeaker(speakers);
  assert.strictEqual(speakers[speakers.length - 1].role, "Guest 3");
  assertUniqueRoles(speakers);

  speakers = setup.removeSpeaker(speakers, 2);
  assertUniqueRoles(speakers);

  speakers = setup.addSpeaker(speakers);
  assert.strictEqual(speakers[speakers.length - 1].role, "Guest 2");
  assertUniqueRoles(speakers);

  speakers = setup.addSpeaker(speakers);
  assert.strictEqual(speakers[speakers.length - 1].role, "Guest 4");
  assertUniqueRoles(speakers);

  const summary = setup.summarize({ speakers, episodeName: "Test", sourceMode: "riverside" });
  assert.strictEqual(summary.speakerCount, speakers.length);
  assert.strictEqual(new Set(summary.roles).size, summary.roles.length);
});

console.log(`\nspeaker role naming: ${passed} assertions passed`);
