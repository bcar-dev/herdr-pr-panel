import { test } from "node:test";
import assert from "node:assert/strict";
import { Selection } from "../../mods/pr-panel/lib/selection.js";

const ORDER = ["a", "b", "c", "d"];
/** @param {Selection} selection */
const ticked = (selection) => [...ORDER, "gone"].filter((id) => selection.has(id));
/** @param {[string, boolean][]} clicks */
function after(...clicks) {
  const selection = new Selection();
  for (const [id, extend] of clicks) selection.click(id, extend, ORDER);
  return selection;
}

test("a click ticks, and another unticks", () => {
  assert.deepEqual(ticked(after(["b", false])), ["b"]);
  assert.equal(after(["b", false], ["b", false]).count(), 0);
});

test("a click that extends ticks everything from the last one, in either direction", () => {
  assert.deepEqual(ticked(after(["b", false], ["d", true])), ["b", "c", "d"]);
  assert.deepEqual(ticked(after(["c", false], ["a", true])), ["a", "b", "c"]);
});

test("with nothing to extend from, only the one clicked is ticked", () => {
  assert.deepEqual(ticked(after(["c", true])), ["c"]);
  assert.deepEqual(ticked(after(["gone", false], ["d", true])), ["d", "gone"]);
  const cleared = after(["a", false]);
  cleared.clear();
  cleared.click("c", true, ORDER);
  assert.deepEqual(ticked(cleared), ["c"]);
});

test("what is no longer listed is unticked", () => {
  const selection = after(["a", false], ["c", true]);
  selection.keepOnly(new Set(["a", "c"]));
  assert.deepEqual(ticked(selection), ["a", "c"]);
});
