import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DRAFT_NEEDS_YOU, GateKind, NEEDS_YOU, PRIORITY, SECTIONS, Site, State, TONE_STATES, Tone, WORK_GATES, Work, siteOf,
} from "../../mods/pr-panel/lib/model.js";
import { githubPull, gitlabPull } from "../fixtures/pulls.js";

test("a pull request read before the panel knew GitLab has no site, and is GitHub's", () => {
  const { site, ...stored } = githubPull();
  assert.equal(site, Site.GITHUB);
  assert.equal(siteOf(/** @type {Pull} */ (stored)), Site.GITHUB);
  assert.equal(siteOf(gitlabPull()), Site.GITLAB);
});

test("every tone but ok and none blocks a card, with a state that has a rank", () => {
  const blocking = Object.values(Tone).filter((tone) => tone !== Tone.OK && tone !== Tone.NONE);
  assert.deepEqual(Object.keys(TONE_STATES).sort(), [...blocking].sort());
  for (const tone of blocking) assert.ok(PRIORITY.includes(TONE_STATES[tone]), tone);
});

test("every state has a rank, and what needs you outranks what does not", () => {
  assert.deepEqual([...PRIORITY].sort(), Object.values(State).sort());
  const rank = (/** @type {string} */ state) => PRIORITY.indexOf(state);
  const others = PRIORITY.filter((state) => !NEEDS_YOU.includes(state));
  assert.ok(Math.max(...NEEDS_YOU.map(rank)) < Math.min(...others.map(rank)));
  for (const state of DRAFT_NEEDS_YOU) assert.ok(NEEDS_YOU.includes(state), state);
  assert.equal(PRIORITY.at(-1), State.READY);
});

test("every piece of work shows on one of the card's gates", () => {
  assert.deepEqual(Object.keys(WORK_GATES).sort(), Object.values(Work).sort());
  for (const gate of Object.values(WORK_GATES)) assert.ok(Object.values(GateKind).includes(gate), gate);
});

test("the sections come in the order the panel shows them", () => {
  assert.deepEqual(SECTIONS.map((section) => section.label),
    ["Needs you", "Ready to merge", "Waiting for approval", "In progress"]);
});
