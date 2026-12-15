import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, status } from "../../mods/pr-panel/lib/gates.js";
import { Work } from "../../mods/pr-panel/lib/model.js";
import { samples } from "../../mods/pr-panel/lib/samples.js";

const NOW = Date.parse("2026-12-11T12:00:00Z");

test("the legend's samples show every gate's every state", () => {
  const { pulls, durations, work } = samples(NOW);
  const gates = pulls.flatMap((pull) => judge(pull, durations, NOW).gates);
  const shown = new Set(gates.map((gate) => `${gate.kind}:${gate.text}`));
  for (const expected of ["branch:Conflict", "branch:Behind 3", "branch:Checking", "branch:Up to date", "checks:Failed",
    "checks:5m left", "checks:Passed", "checks:2/2", "checks:No checks", "reviews:Changes", "reviews:Waiting",
    "reviews:Approved", "reviews:No review", "threads:2 open", "threads:Resolved", "threads:None"]) {
    assert.ok(shown.has(expected), expected);
  }
  assert.deepEqual(Object.values(work).sort(), [Work.REBASING, Work.CONFLICT_AGENT, Work.MERGING].sort());
  assert.ok(pulls.some((pull) => pull.draft));
});

test("the Waiting tooltip names every reviewer, the ones past the circles too", () => {
  const { pulls, durations } = samples(NOW);
  const tips = pulls.map((pull) => judge(pull, durations, NOW).gates[2])
    .filter((gate) => (gate.people?.length ?? 0) > 3);
  assert.equal(tips.length, 1);
  for (const person of /** @type {string[]} */ (tips[0].people)) assert.ok(tips[0].tip.includes(person), person);
  assert.doesNotMatch(tips[0].tip, /more/);
});

test("the Waiting tooltip says what is left, then whom to chase as an English list", () => {
  const { pulls, durations } = samples(NOW);
  const tips = pulls.map((pull) => judge(pull, durations, NOW).gates[2]).filter((gate) => gate.text === "Waiting")
    .map((gate) => gate.tip.split("\n"));
  for (const [left] of tips) {
    assert.match(left, /^(\d+ approvals? left( from \w+)?|Approval required|No approval required)$/);
  }
  const five = /^Chase [^,]+, [^,]+, [^,]+, [^,]+ and [^,]+ for a review$/;
  assert.ok(tips.some(([, ask]) => five.test(ask)), "five names");
  assert.ok(tips.some(([, ask]) => /^Chase [^,]+ and [^,]+ for a review$/.test(ask)), "two names");
});

test("each card's status says what blocks it, in the most urgent blocking gate's words, or that it is ready", () => {
  const { pulls, durations } = samples(NOW);
  const said = Object.fromEntries(pulls.map((pull) => [pull.title, status(judge(pull, durations, NOW))]));
  assert.equal(said["Conflict: a click starts an agent that resolves it"].text, "Conflicts with dev");
  assert.equal(said["Behind its base: a click rebases it"].text, "3 commits behind dev");
  assert.equal(said["Failed pipeline"].text, "Pipeline failed");
  assert.equal(said["Pipeline running, with the time left"].text, "Pipeline running, 5m left");
  assert.equal(said["Unresolved threads: a click opens the first"].text, "2 open threads");
  assert.deepEqual(said["Waiting for approval: two reviewers"], { text: "Waiting on", gate: 2,
    people: ["Erika M", "Max M"] });
  assert.equal(said["Waiting for approval: no reviewer asked yet"].text, "No reviewer yet");
  assert.deepEqual(said["Waiting for approval: a group's rule, nobody of it asked"],
    { text: "Needs platform", gate: 2 });
  assert.deepEqual(said["Ready to merge: GitHub checks"], { text: "Ready to merge", gate: -1 });
  assert.equal(said["Draft: dimmed until ready"].text, "Draft");
  assert.equal(said["Everything at once: conflict, failed checks, changes, open threads"].text, "Conflicts with dev");
});
