import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { HOVER_FOCUS_MS } from "../../mods/pr-panel/parts/keyboard.js";
import { Panel } from "../../mods/pr-panel/parts/panel.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, githubPull } from "../fixtures/pulls.js";
import { storeRead } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { fire } from "../fixtures/tree.js";

/** @type {any} */
let context;
/** @type {Panel} */
let panel;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
  storeRead([githubPull()]);
  panel = new Panel({}, context);
  stub.focused = () => ({ pane: "p1", terminal: "t1" });
});
afterEach(() => clock.stop());

/** @param {boolean} hovered */
const hover = (hovered) => fire(/** @type {any} */ (panel.render(THEME)), "on_hover", hovered, context);

test("the panel takes the keyboard once the pointer rests on it, and gives it back to the pane when it leaves", () => {
  hover(true);
  assert.equal(panel.focus.is_focused(), false);
  context.wait(HOVER_FOCUS_MS);
  assert.equal(panel.focus.is_focused(), true);
  hover(false);
  assert.deepEqual(recorded.ran, [["pane.focus", { pane: "p1" }]]);
});

test("a pointer that only crosses the panel takes nothing", () => {
  hover(true);
  hover(false);
  context.wait(HOVER_FOCUS_MS);
  assert.equal(panel.focus.is_focused(), false);
  assert.deepEqual(recorded.ran, []);
});

test("the keyboard goes back to a terminal shown without a pane, and nowhere when there is none", () => {
  panel.focus.focus();
  stub.focused = () => null;
  hover(false);
  assert.deepEqual(recorded.ran, []);
  stub.focused = () => ({ pane: null, terminal: "t1" });
  hover(false);
  assert.deepEqual(recorded.ran, [["pane.focus", { terminal: "t1" }]]);
});

test("an open menu or reviewers' picker keeps the keyboard where it is", () => {
  panel.picker.open(githubPull(), context);
  hover(true);
  context.wait(HOVER_FOCUS_MS);
  assert.equal(panel.focus.is_focused(), false);
  panel.picker.close(context);
  panel.focus.focus();
  panel.menu.open(githubPull(), {}, context);
  hover(false);
  assert.deepEqual(recorded.ran, []);
});
