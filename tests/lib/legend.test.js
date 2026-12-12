import { test } from "node:test";
import assert from "node:assert/strict";
import { judge } from "../../mods/pr-panel/lib/gates.js";
import { LEGEND, LEGEND_STATES, findLook, findState, legendCards } from "../../mods/pr-panel/lib/legend.js";
import { GateKind, State, Tone, Work } from "../../mods/pr-panel/lib/model.js";
import { samples } from "../../mods/pr-panel/lib/samples.js";
import { NOW, githubPull } from "../fixtures/pulls.js";

const { judged, work } = legendCards(NOW);

test("the legend's cards are the samples, judged, with the work under way on them", () => {
  const sample = samples(NOW);
  assert.deepEqual(judged.map((item) => item.pull.url), sample.pulls.map((pull) => pull.url));
  assert.deepEqual(judged[0], judge(sample.pulls[0], sample.durations, NOW));
  assert.deepEqual(work, sample.work);
});

test("a sample has every look the legend shows, and a problem's look blocks its card there", () => {
  for (const block of LEGEND) {
    for (const look of block.looks) {
      const at = findLook(judged, work, block.kind, look);
      assert.ok(at, `${block.label}: ${look.name}`);
      const problem = look.tone !== Tone.OK && look.tone !== Tone.NONE;
      assert.equal(at.item.lit === at.index, problem, `${block.label}: ${look.name} blocks only if it is a problem`);
    }
  }
});

test("a look is found on a card where it blocks, before a card where another gate blocks", () => {
  const waiting = { reviewDecision: "REVIEW_REQUIRED", latestOpinionatedReviews: { nodes: [] } };
  const behind = judge(githubPull({ ...waiting, mergeStateStatus: "BEHIND" }), {}, NOW);
  const blocking = judge(githubPull(waiting, { url: "https://github.com/example/storefront/pull/2" }), {}, NOW);
  const look = { tone: Tone.WAITING, people: false, name: "No reviewer" };
  assert.deepEqual(findLook([behind, blocking], {}, GateKind.REVIEWS, look), { item: blocking, index: 2 });
  assert.deepEqual(findLook([behind], {}, GateKind.REVIEWS, look), { item: behind, index: 2 },
    "a card where it does not block, when no other card has it");
});

test("a look matches only with the same work under way and, for a review, someone left to chase or not", () => {
  const conflict = judge(githubPull({ mergeable: "CONFLICTING" }), {}, NOW);
  const look = { tone: Tone.CONFLICT, work: Work.CONFLICT_AGENT, name: "Agent starting" };
  assert.equal(findLook([conflict], {}, GateKind.BRANCH, look), null);
  assert.ok(findLook([conflict], { [conflict.pull.url]: Work.CONFLICT_AGENT }, GateKind.BRANCH, look));
  const unasked = judge(githubPull({ reviewDecision: "REVIEW_REQUIRED", latestOpinionatedReviews: { nodes: [] } }), {},
    NOW);
  assert.equal(findLook([unasked], {}, GateKind.REVIEWS, { tone: Tone.WAITING, people: true, name: "Waiting" }), null);
  assert.ok(findLook([unasked], {}, GateKind.REVIEWS, { tone: Tone.WAITING, people: false, name: "No reviewer" }));
  assert.ok(findLook([unasked], {}, GateKind.REVIEWS, { tone: Tone.WAITING, name: "Any" }));
});

test("a sample has every state no gate gives, and a card some gate blocks is not one", () => {
  for (const state of LEGEND_STATES) assert.ok(findState(judged, state), state);
  assert.equal(findState([judge(githubPull({ mergeable: "CONFLICTING" }), {}, NOW)], State.CONFLICT), null);
  assert.equal(findState([], State.READY), null);
});
