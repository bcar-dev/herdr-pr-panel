import { test } from "node:test";
import assert from "node:assert/strict";
import { LEARNED_RUNS, median, timeLeft, workflowsToLearn } from "../../mods/pr-panel/lib/durations.js";
import { Tone } from "../../mods/pr-panel/lib/model.js";
import { NOW, check, githubPull } from "../fixtures/pulls.js";

const MINUTE = 60_000;
const TTL = 30 * MINUTE;
/** @param {number} minutes */
const minutesAgo = (minutes) => new Date(NOW - minutes * MINUTE).toISOString();
/** @param {Partial<Check>[]} checks */
const running = (checks) => githubPull({}, { checks: checks.map((overrides) => check({ tone: Tone.RUNNING,
  ...overrides })) });

test("a length is learned from the last five passed runs", () => {
  assert.equal(LEARNED_RUNS, 5);
});

test("the median is the middle of the runs that took any time", () => {
  assert.equal(median([300, 0, 100, 200]), 200);
  assert.equal(median([400, 100, 300, 200]), 300, "of an even count, the upper middle");
  assert.equal(median([0, -1]), null);
  assert.equal(median([]), null);
});

test("the time left is the workflow's median less how long its run has run", () => {
  assert.equal(timeLeft(running([{ startedAt: minutesAgo(2) }]), { 7: 6 * MINUTE }, NOW), 4 * MINUTE);
});

test("a run's checks count from the one that started first", () => {
  const pull = running([{ startedAt: minutesAgo(2) }, { startedAt: minutesAgo(3), name: "lint" }]);
  assert.equal(timeLeft(pull, { 7: 6 * MINUTE }, NOW), 3 * MINUTE);
});

test("of several runs, the one with the longest time left counts", () => {
  const pull = running([{ startedAt: minutesAgo(1) }, { startedAt: minutesAgo(1), run: 10, workflow: 8 }]);
  assert.equal(timeLeft(pull, { 7: 6 * MINUTE, 8: 20 * MINUTE }, NOW), 19 * MINUTE);
});

test("there is no time left to tell without a running run, a learned length, or before the run is late", () => {
  assert.equal(timeLeft(githubPull(), {}, NOW), null, "nothing runs");
  assert.equal(timeLeft(running([{ startedAt: minutesAgo(1) }]), {}, NOW), null, "no length learned");
  assert.equal(timeLeft(running([{ startedAt: minutesAgo(1) }]), { 7: 0 }, NOW), null, "a length of nothing");
  assert.equal(timeLeft(running([{ startedAt: minutesAgo(9) }]), { 7: 6 * MINUTE }, NOW), null, "late");
  const unknown = running([{ startedAt: minutesAgo(1) }, { startedAt: minutesAgo(1), run: 10, workflow: 8 }]);
  assert.equal(timeLeft(unknown, { 7: 6 * MINUTE }, NOW), null, "one run's length unknown");
});

test("a running check with no run, workflow or start does not count", () => {
  for (const missing of [{ run: null }, { workflow: null }, { startedAt: null }]) {
    assert.equal(timeLeft(running([missing]), { 7: 6 * MINUTE }, NOW), null, JSON.stringify(missing));
  }
});

test("only running workflows not learned lately are learned, each with its repository", () => {
  const pulls = [
    githubPull({}, { nameWithOwner: "example/storefront", checks: [check({ tone: Tone.RUNNING, workflow: "7" }),
      check({ tone: Tone.OK, workflow: "8" })] }),
    githubPull({}, { nameWithOwner: "example/catalog", checks: [
      check({ tone: Tone.RUNNING, workflow: "gitlab:example/catalog" }),
      check({ tone: Tone.RUNNING, workflow: null })] }),
    githubPull({}, { nameWithOwner: "example/auth", checks: [check({ tone: Tone.RUNNING, workflow: "9" })] }),
  ];
  const known = { 7: { ms: MINUTE, at: NOW - MINUTE }, 9: { ms: MINUTE, at: NOW - TTL } };
  assert.deepEqual([...workflowsToLearn(pulls, known, NOW, TTL)],
    [["gitlab:example/catalog", "example/catalog"], ["9", "example/auth"]]);
});
