"use strict";

// Social context review smoke suite for Podcast Design Canvas (#34).
// Run with: `node tests/social-context.test.js`.

const assert = require("assert");
const setup = require("../app/episode-setup.js");
const moments = require("../app/visual-moments.js");
const context = require("../app/social-context.js");
const exportApi = require("../app/episode-export.js");
const style = require("../app/episode-style.js");
const audio = require("../app/audio-polish.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok ${name}`);
}

function episodeWithSocialLinks() {
  const draft = setup.createDraft();
  draft.episodeName = "Founders Unfiltered #7";
  draft.sourceMode = "upload";
  draft.speakers = [
    Object.assign(setup.createSpeaker("Host"), {
      name: "Sam Rivera",
      fileName: "sam.mp4",
      social: {
        website: "https://samrivera.show",
        twitter: "https://x.com/samrivera",
        instagram: "",
        linkedin: "",
      },
    }),
    Object.assign(setup.createSpeaker("Guest 1"), {
      name: "Dana Kim",
      fileName: "dana.mp4",
      social: {
        website: "",
        twitter: "",
        instagram: "https://instagram.com/danakim",
        linkedin: "https://linkedin.com/in/dana-kim",
      },
    }),
  ];
  return setup.summarize(draft);
}

test("createReview derives names, brands, topics, and spelling hints from social links", () => {
  const episode = episodeWithSocialLinks();
  const review = context.createReview(episode);
  assert.strictEqual(review.speakers.length, 2);
  assert.strictEqual(review.speakers[0].displayName, "Sam Rivera");
  assert.ok(review.speakers[0].brand.length > 0);
  assert.ok(/Founders/i.test(review.speakers[0].topics));
  assert.ok(review.speakers[0].spellingHints.indexOf("Sam Rivera") >= 0);
  assert.ok(review.speakers[1].socialCount >= 2);
});

test("updateSpeakerReview and approveReview keep creator edits", () => {
  let review = context.createReview(episodeWithSocialLinks());
  review = context.updateSpeakerReview(review, 0, {
    brand: "Rivera Media",
    topics: "Founders, Startups",
    spellingHints: "Sam Rivera, Rivera, Sam",
  });
  assert.strictEqual(review.speakers[0].brand, "Rivera Media");
  assert.strictEqual(review.approved, false);
  review = context.approveReview(review);
  assert.strictEqual(review.approved, true);
  assert.strictEqual(review.speakers[0].approved, true);
});

test("applyContextToBoard enriches captions, titles, and callouts with approved hints", () => {
  let review = context.createReview(episodeWithSocialLinks());
  review = context.updateSpeakerReview(review, 0, {
    brand: "Rivera Media",
    topics: "Founders, Startups",
    spellingHints: "Sam Rivera, Rivera, Sam",
  });
  review = context.approveReview(review);

  let board = moments.createBoard(episodeWithSocialLinks());
  board = moments.addMoment(board, "caption", { time: 30, text: "Welcome back", speakerRole: "Host" });
  board = moments.addMoment(board, "title", { time: 60, text: "Section title", speakerRole: "Host" });
  board = moments.addMoment(board, "callout", { time: 90, text: "Big news", speakerRole: "Host" });
  board = context.applyContextToBoard(board, review);

  const items = moments.listMoments(board);
  assert.ok(/Sam Rivera/.test(items[0].text));
  assert.ok(/Rivera Media/.test(items[0].text));
  assert.ok(/Rivera Media:/.test(items[1].text));
  assert.ok(/^Founders:/.test(items[2].text));
});

test("applySpelling fixes alternate spellings using approved hints", () => {
  let review = context.createReview(episodeWithSocialLinks());
  review = context.updateSpeakerReview(review, 0, {
    spellingHints: "Sam Rivera, Rivera, Sam",
  });
  review = context.approveReview(review);
  const fixed = context.applySpelling("Rivera joins the show", review);
  assert.strictEqual(fixed, "Sam Rivera joins the show");
});

test("summarizeReview rolls approved context into an export-friendly line", () => {
  let review = context.createReview(episodeWithSocialLinks());
  review = context.approveReview(review);
  const summary = context.summarizeReview(review);
  assert.ok(summary.reviewLine.indexOf("Social context:") === 0);
  assert.ok(/approved/i.test(summary.reviewLine));
});

test("ACCEPTANCE: social links → approve context → captions/callouts/export reflect hints", () => {
  const episode = episodeWithSocialLinks();
  let review = context.createReview(episode);
  review = context.updateSpeakerReview(review, 0, {
    brand: "Rivera Media",
    topics: "Founders, Startups",
    spellingHints: "Sam Rivera, Rivera, Sam",
  });
  review = context.approveReview(review);

  let board = moments.createBoard(episode);
  board = moments.addMoment(board, "caption", { time: "1:00", text: "Welcome back", speakerRole: "Host" });
  board = moments.addMoment(board, "callout", { time: "1:30", text: "Rivera shares an update", speakerRole: "Host" });
  board = context.applyContextToBoard(board, review);

  const caption = moments.listMoments(board)[0];
  const callout = moments.listMoments(board)[1];
  assert.ok(caption.text.indexOf("Sam Rivera") >= 0);
  assert.ok(caption.text.indexOf("Rivera Media") >= 0);
  assert.ok(callout.text.indexOf("Sam Rivera") >= 0);
  assert.ok(/^Founders:/.test(callout.text));

  const ctx = {
    audioPolish: audio.summarizePolish(audio.createPolish(episode)),
    appliedStyle: style.summarizeStyle(style.createSelection(), episode.speakerCount),
    templateName: "Founders Format",
    momentsSummary: moments.summarizeBoard(board),
    contextSummary: context.summarizeReview(review),
  };
  const job = exportApi.createExport(episode, { templateName: "Founders Format" });
  const finalSummary = exportApi.buildFinalSummary(episode, ctx, job);
  assert.ok(finalSummary.lines.some((line) => line.indexOf("Social context:") === 0));
});

console.log(`\nsocial context: ${passed} assertions passed`);
