import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared, stub } from "herdr";
import { DEFAULT_BUTTON_BLOCK, Palette, Size } from "../../mods/pr-panel/config.js";
import { PanelButton } from "../../mods/pr-panel/parts/button.js";
import { ElementId } from "../../mods/pr-panel/parts/ids.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, githubPull } from "../fixtures/pulls.js";
import { StoreKey, storeRead } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { byId, elements, fire, handles, last, styled, texts, tipOf } from "../fixtures/tree.js";

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
});
afterEach(() => clock.stop());

const SHOWN_LAYOUT = { id: "root",
  children: [{ id: "panel", children: [{ id: "panel-body", active: "pull-requests" }] }] };

/** A button and a way to draw it, as its view does */
function button() {
  const made = new PanelButton();
  const hints = /** @type {any} */ (made).hints;
  const draw = () => /** @type {any} */ (made.render(THEME));
  return { made, hints, draw };
}
/** The button inside the drawn bar @param {any} bar */
const control = (bar) => byId(bar, ElementId.BUTTON);
/** The count beside the icon, before the tooltip's anchor, if any @param {any} bar */
const countOf = (bar) => (control(bar).$children.length > 2 ? control(bar).$children[1] : null);

test("the button joins the tab bar's side panels and draws in the top bar's band", () => {
  const bar = button().draw();
  assert.equal(bar.$id, ElementId.BUTTON_BAR);
  assert.equal(last(bar.$children[0], "h"), Size.BAND);
  assert.ok(recorded.ran.length === 0);
});

test("the button counts the pull requests that need you, in the needs color", () => {
  storeRead([githubPull({ mergeable: "CONFLICTING" }), githubPull({}, { behind: 1 }), githubPull()]);
  const number = countOf(button().draw());
  assert.deepEqual([texts(number), last(number, "text_color")], [["2"], Palette.NEEDS.dark]);
});

test("with nothing that needs you, the button counts what is ready to merge, in the ready color", () => {
  storeRead([githubPull(), githubPull()]);
  const number = countOf(button().draw());
  assert.deepEqual([texts(number), last(number, "text_color")], [["2"], Palette.READY.dark]);
});

test("with nothing to count, the button shows its icon alone", () => {
  storeRead([githubPull({ isDraft: true })]);
  assert.equal(countOf(button().draw()), null);
});

test("the tooltip says the list is being read, then counts each section", () => {
  const { hints, draw } = button();
  assert.deepEqual(tipOf(hints, draw, ElementId.BUTTON), ["Reading your pull/merge requests"]);
  storeRead([githubPull(), githubPull({ mergeable: "CONFLICTING" })]);
  assert.deepEqual(tipOf(hints, draw, ElementId.BUTTON),
    ["Pull/Merge requests:", "• Needs you", "1", "• Ready to merge", "1"]);
  storeRead([]);
  assert.deepEqual(tipOf(hints, draw, ElementId.BUTTON), ["No open pull/merge request assigned to you"]);
});

test("after a failed read, the tooltip says why, and an empty list shows the unread icon", () => {
  const { hints, draw } = button();
  storeRead([], { error: "HTTP 502" });
  assert.deepEqual(tipOf(hints, draw, ElementId.BUTTON), ["Pull/Merge requests: HTTP 502"]);
  const icon = control(draw()).$children[0];
  assert.deepEqual([icon.$kind, icon.$args[0]], ["svg", "mods/pr-panel/icons/circle-dashed.svg"]);
  storeRead([githubPull()], { error: "HTTP 502" });
  assert.equal(control(draw()).$children[0].$kind, "div", "the logo, while the last cards still show");
});

test("the button is lit while the panel shows, and lifts under the pointer", () => {
  const hidden = control(button().draw());
  assert.deepEqual([last(hidden, "bg"), last(hidden, "text_color")], [THEME.chrome, THEME.muted]);
  assert.equal(last(styled(hidden, "hover"), "bg"), THEME.hover);
  stub.layout = () => SHOWN_LAYOUT;
  const shown = control(button().draw());
  assert.deepEqual([last(shown, "bg"), last(shown, "text_color")], [THEME.selected, THEME.foreground]);
});

test("a click shows or hides the panel, and a press stays out of the bar that drags the window", () => {
  const shown = control(button().draw());
  fire(shown, "on_mouse_down:left", {}, context);
  fire(shown, "on_click", {}, context);
  assert.equal(context.stopped, 1);
  assert.deepEqual(recorded.ran.map(([command]) => command), ["layout.select", "layout.show"]);
});

test("a set width centers the icon and the count, with no side padding", () => {
  stub.props = () => ({ width: 64 });
  const sized = control(button().draw());
  assert.deepEqual([last(sized, "w"), last(sized, "px")], [64, 0]);
  assert.ok(sized.$calls.some((/** @type {[string]} */ [name]) => name === "justify_center"));
  stub.props = () => null;
  const free = control(button().draw());
  assert.deepEqual([last(free, "w"), last(free, "px")], [undefined, Size.BAR_PADDING]);
});

test("the button sets its block's width to its own, in layout pixels, once per width", () => {
  stub.settings = () => ({ zoom: 2 });
  stub.props = () => ({ block: "my-button" });
  const shown = control(button().draw());
  fire(shown, "on_size_change", { width: 80 });
  fire(shown, "on_size_change", { width: 80 });
  stub.settings = () => ({});
  fire(shown, "on_size_change", { width: 80 });
  assert.deepEqual(recorded.ran, [["layout.resize", { id: "my-button", px: 40 }],
    ["layout.resize", { id: "my-button", px: 80 }]]);
  stub.props = () => ({});
  fire(control(button().draw()), "on_size_change", { width: 50 });
  assert.deepEqual(recorded.ran.at(-1), ["layout.resize", { id: DEFAULT_BUTTON_BLOCK, px: 50 }]);
});

test("the icon glows while a pull request has just turned ready, and the button knows when to draw again", () => {
  const { made, draw } = button();
  assert.equal(made.glowChanged(NOW), false);
  setShared(StoreKey.GLOW_UNTIL, NOW + 30_000);
  assert.equal(made.glowChanged(NOW), true);
  const glowing = control(draw()).$children[0];
  assert.ok(elements(glowing).some((element) => handles(element, "loop") || element.$calls.some(
    (/** @type {[string]} */ [name]) => name === "loop")), "the halo breathes");
  assert.equal(made.glowChanged(NOW), false);
  assert.equal(made.glowChanged(NOW + 30_000), true, "the glow ended");
});
