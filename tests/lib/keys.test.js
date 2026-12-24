import { test } from "node:test";
import assert from "node:assert/strict";
import { Keys, capsOf, matches } from "../../mods/pr-panel/lib/keys.js";

/**
 * @param {string} key
 * @param {Record<string, boolean>} [modifiers]
 */
const press = (key, modifiers) => ({ key, modifiers });

test("a letter takes no modifier, except Shift on the tick", () => {
  assert.equal(matches(press("r"), Keys.RELOAD, true), true);
  assert.equal(matches(press("R", { shift: true }), Keys.RELOAD, true), false);
  assert.equal(matches(press("X", { shift: true }), Keys.TICK, true), true);
  assert.equal(matches(press("x", { platform: true }), Keys.TICK, true), false);
});

test("the copy takes Command on a Mac and Ctrl elsewhere, with no other modifier", () => {
  assert.equal(matches(press("c", { platform: true }), Keys.COPY, true), true);
  assert.equal(matches(press("c", { control: true }), Keys.COPY, true), false);
  assert.equal(matches(press("c", { control: true }), Keys.COPY, false), true);
  assert.equal(matches(press("c", { platform: true, alt: true }), Keys.COPY, true), false);
  assert.equal(matches(press("c"), Keys.COPY, true), false);
});

test("a shortcut's keycaps are the system's", () => {
  assert.deepEqual(capsOf(Keys.COPY, true), ["⌘", "C"]);
  assert.deepEqual(capsOf(Keys.COPY, false), ["Ctrl", "C"]);
  assert.deepEqual(capsOf(Keys.TICK, true), ["X"]);
});
