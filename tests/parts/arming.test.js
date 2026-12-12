import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { ARMED_MS, Arming } from "../../mods/pr-panel/parts/arming.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { MERGE_URL, NOW, PULL_URL } from "../fixtures/pulls.js";

/** @type {any} */
let context;
/** @type {Arming} */
let arming;
/** @type {string[]} */
let merged;

beforeEach(() => {
  clock.start(NOW);
  context = fakeContext();
  arming = new Arming();
  merged = [];
});
afterEach(() => clock.stop());

/**
 * Clicks a pull request's Merge button
 * @param {string} url
 */
function press(url) {
  arming.press(url, async () => { merged.push(url); }, context);
}

test("a first click arms the button, and a second click on it merges", async () => {
  press(PULL_URL);
  assert.deepEqual([arming.isArmed(PULL_URL), merged], [true, []]);
  press(PULL_URL);
  await context.settle();
  assert.deepEqual([arming.isArmed(PULL_URL), merged, context.notified], [false, [PULL_URL], 2]);
});

test("an armed button disarms itself 4 seconds later", () => {
  press(PULL_URL);
  context.wait(ARMED_MS - 1);
  assert.equal(arming.isArmed(PULL_URL), true);
  context.wait(1);
  assert.deepEqual([arming.isArmed(PULL_URL), ARMED_MS], [false, 4_000]);
});

test("arming another button disarms the first, and the first one's wait leaves the new one armed", () => {
  press(PULL_URL);
  context.wait(ARMED_MS / 2);
  press(MERGE_URL);
  assert.deepEqual([arming.isArmed(PULL_URL), arming.isArmed(MERGE_URL)], [false, true]);
  context.wait(ARMED_MS / 2);
  assert.equal(arming.isArmed(MERGE_URL), true);
  context.wait(ARMED_MS / 2);
  assert.equal(arming.isArmed(MERGE_URL), false);
  assert.deepEqual(merged, []);
});

test("disarming tells whether a button was armed", () => {
  assert.equal(arming.disarm(context), false);
  press(PULL_URL);
  assert.deepEqual([arming.disarm(context), arming.isArmed(PULL_URL)], [true, false]);
});
