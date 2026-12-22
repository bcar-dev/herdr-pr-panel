import { test } from "node:test";
import assert from "node:assert/strict";
import { judge } from "../../mods/pr-panel/lib/gates.js";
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
