import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { fill } from "../../mods/pr-panel/lib/format.js";
import { linkList } from "../../mods/pr-panel/lib/links.js";
import { Section } from "../../mods/pr-panel/lib/model.js";
import { ElementId } from "../../mods/pr-panel/parts/ids.js";
import { Panel } from "../../mods/pr-panel/parts/panel.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, PULL_URL, githubPull, gitlabPull } from "../fixtures/pulls.js";
import { ok, shell } from "../fixtures/shell.js";
import { storeRead } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { byId, fire, ids, last, texts, tipOf } from "../fixtures/tree.js";

const HUB = "example/storefront#118";
const LAB = "example/catalog!491";
const hub = githubPull({ updatedAt: "2026-12-11T11:00:00Z" });
const lab = gitlabPull();
const COPY = { key: "c", modifiers: { platform: true } };
const AT = { local_position: { x: 40, y: 12 } };

/** @type {any} */
let context;
/** @type {Panel} */
let panel;
beforeEach(() => {
  reset();
  stub.window = () => ({ platform: "macos", visible: true });
  clock.start(NOW);
  context = fakeContext();
  storeRead([lab, hub]);
  panel = new Panel({}, context);
});
afterEach(() => clock.stop());

const draw = () => /** @type {any} */ (panel.render(THEME));
/** @param {string} id @param {string} key */
const has = (id, key) => ids(draw()).includes(fill(id, { key }));
/** @param {string} key @param {boolean} [hovered] */
const point = (key, hovered = true) => fire(byId(draw(), fill(ElementId.CARD, { key })), "on_hover", hovered, context);
/** @param {string} key @param {boolean} [shift] */
function tick(key, shift = false) {
  point(key);
  fire(byId(draw(), fill(ElementId.TICK, { key })), "on_click", { modifiers: { shift } }, context);
}
/** @param {string} key @param {any} [event] */
const rightClick = (key, event = AT) => fire(byId(draw(), fill(ElementId.CARD, { key })), "on_mouse_down:right", event,
  context);
/** @param {string} key */
const menu = (key) => byId(draw(), fill(ElementId.MENU, { key }));
/** @param {string} key */
const labels = (key) => menu(key).$children.map((/** @type {any} */ row) => texts(row)[0]);
/** @param {string} key @param {number} nth */
const choose = (key, nth) => fire(menu(key).$children[nth], "on_click", {}, context);

test("the tick box takes the age's place under the pointer, and stays once ticked", () => {
  assert.equal(has(ElementId.TICK, HUB), false);
  point(HUB);
  assert.deepEqual([has(ElementId.TICK, HUB), has(ElementId.TICK, LAB)], [true, false]);
  point(HUB, false);
  assert.equal(has(ElementId.TICK, HUB), false);
  tick(HUB);
  point(HUB, false);
  assert.equal(last(byId(draw(), fill(ElementId.TICK, { key: HUB })), "checked"), true);
  assert.match(tipOf(panel.hints, draw, fill(ElementId.TICK, { key: HUB }))[0], /^Select it/);
});

test("a late leave of one card keeps the pointer on the next", () => {
  point(HUB);
  point(LAB);
  point(HUB, false);
  assert.equal(has(ElementId.TICK, LAB), true);
});

test("the pill copies the ticked cards in the list's order and keeps them, and its cross clears them", () => {
  assert.ok(!ids(draw()).includes(ElementId.PILL_COPY));
  tick(LAB);
  assert.deepEqual(texts(byId(draw(), ElementId.PILL)), ["1 selected", "Copy link"]);
  tick(HUB);
  assert.deepEqual(texts(byId(draw(), ElementId.PILL)), ["2 selected", "Copy links"]);
  fire(byId(draw(), ElementId.PILL_COPY), "on_click", {}, context);
  assert.equal(context.clipboard, linkList([hub, lab]));
  assert.deepEqual(recorded.notified, [{ title: "Copied 2 links", level: "success", timeout: 3000 }]);
  assert.equal(panel.ticks.count(), 2);
  fire(byId(draw(), ElementId.PILL_CLEAR), "on_click", {}, context);
  assert.equal(panel.ticks.count(), 0);
});

test("Shift and a click ticks a range", () => {
  storeRead([hub, lab, githubPull({ number: 9, url: "https://github.com/example/storefront/pull/9",
    updatedAt: "2026-12-11T09:00:00Z" })]);
  tick(HUB);
  tick("example/storefront#9", true);
  assert.equal(panel.ticks.count(), 3);
});

test("a right-click's menu copies, selects or opens its card, whatever else is ticked", async () => {
  stub.exec = shell({ open: ok() });
  tick(LAB);
  rightClick(HUB);
  assert.deepEqual(labels(HUB), ["Copy link", "Select", "Open on GitHub"]);
  choose(HUB, 0);
  assert.equal(context.clipboard, linkList([hub]));
  assert.equal(has(ElementId.MENU, HUB), false);
  rightClick(HUB);
  choose(HUB, 2);
  assert.deepEqual(recorded.executed.map(([, [url]]) => url), [PULL_URL]);
  rightClick(HUB, {});
  choose(HUB, 1);
  assert.equal(panel.ticks.count(), 2);
});

test("the menu of the only ticked card offers to deselect it", () => {
  tick(HUB);
  rightClick(HUB);
  assert.equal(labels(HUB)[1], "Deselect");
});

test("the menu of one of several ticked cards acts on them all", () => {
  tick(HUB);
  tick(LAB);
  rightClick(LAB);
  assert.deepEqual(labels(LAB), ["Copy 2 links", "Clear selection"]);
  choose(LAB, 0);
  assert.equal(context.clipboard, linkList([hub, lab]));
  rightClick(LAB);
  choose(LAB, 1);
  assert.equal(panel.ticks.count(), 0);
});

test("the menu opens at the pointer, whatever the zoom", () => {
  stub.settings = () => ({ zoom: 2 });
  rightClick(HUB);
  assert.deepEqual([panel.menu.opened.x, panel.menu.opened.y], [20, 6]);
});

test("the menu keeps its presses, and closes on a press outside, on Escape or with its card", () => {
  rightClick(HUB);
  for (const handler of ["on_mouse_down:left", "on_mouse_down:right", "on_mouse_move"]) {
    fire(menu(HUB), handler, {}, context);
  }
  assert.equal(context.stopped, 3);
  fire(menu(HUB), "on_mouse_down_out", {}, context);
  assert.equal(panel.menu.opened, null);
  rightClick(HUB);
  panel.keyDown({ key: "escape" }, context);
  assert.equal(panel.menu.opened, null);
  rightClick(HUB);
  storeRead([lab]);
  draw();
  assert.equal(panel.menu.opened, null);
});

test("the menu's keys act on its card, and it leaves the others alone", () => {
  tick(LAB);
  rightClick(HUB);
  panel.keyDown({ key: "l" }, context);
  assert.equal(panel.legendShown, false);
  panel.keyDown(COPY, context);
  assert.equal(context.clipboard, linkList([hub]));
});

test("the keys tick and copy the card under the pointer, or copy the ticked ones, and Escape clears them", () => {
  draw();
  panel.keyDown(COPY, context);
  assert.equal(context.clipboard, null);
  point(HUB);
  panel.keyDown(COPY, context);
  assert.equal(context.clipboard, linkList([hub]));
  point(LAB);
  panel.keyDown({ key: "x" }, context);
  point(HUB);
  panel.keyDown(COPY, context);
  assert.equal(context.clipboard, linkList([lab]));
  panel.keyDown({ key: "escape" }, context);
  assert.equal(panel.ticks.count(), 0);
});

test("while the legend shows, the keys tick and copy nothing, and the pill hides", () => {
  tick(HUB);
  panel.keyDown({ key: "l" }, context);
  assert.ok(!ids(draw()).includes(ElementId.PILL));
  panel.keyDown(COPY, context);
  panel.keyDown({ key: "x" }, context);
  assert.deepEqual([context.clipboard, panel.ticks.count()], [null, 1]);
});

test("a folded card stays ticked, and one gone from the list does not", () => {
  tick(HUB);
  tick(LAB);
  panel.folds.toggle(Section.READY);
  draw();
  assert.equal(panel.ticks.count(), 2);
  storeRead([lab]);
  draw();
  assert.equal(panel.ticks.count(), 1);
  storeRead([]);
  draw();
  assert.equal(panel.ticks.count(), 0);
});

test("a right press gives the panel the keyboard", () => {
  fire(draw(), "on_mouse_down:right", {}, context);
  assert.equal(panel.focus.focused, 1);
});
