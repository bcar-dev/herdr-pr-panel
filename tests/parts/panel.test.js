import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { fill } from "../../mods/pr-panel/lib/format.js";
import { samples } from "../../mods/pr-panel/lib/samples.js";
import { Section } from "../../mods/pr-panel/lib/model.js";
import { ElementId } from "../../mods/pr-panel/parts/ids.js";
import { Panel } from "../../mods/pr-panel/parts/panel.js";
import { Phase, RELOAD_MIN_MS } from "../../mods/pr-panel/parts/reload.js";
import { CLEAR } from "../../mods/pr-panel/parts/look.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, githubPull } from "../fixtures/pulls.js";
import { failed, shell } from "../fixtures/shell.js";
import { storeRead } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { byId, calls, fire, handles, idStart, ids, last, styled, texts } from "../fixtures/tree.js";

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
});
afterEach(() => clock.stop());

/** @param {string} section one of Section */
const headingId = (section) => fill(ElementId.SECTION, { section });
const READY_HEADING = headingId(Section.READY);

/**
 * A key press, with the modifiers held
 * @param {string} key
 * @param {Record<string, boolean>} [modifiers]
 */
const press = (key, modifiers) => ({ key, modifiers });
/** @param {Panel} panel */
const draw = (panel) => /** @type {any} */ (panel.render(THEME));
/** The ids of a drawn panel's cards @param {any} drawn */
const cardIds = (drawn) => ids(drawn).filter((id) => id.startsWith(idStart(ElementId.CARD)));
/** The ids of a drawn panel's section headings, each its section's first row @param {any} drawn */
const headings = (drawn) => byId(drawn, ElementId.LIST).$children
  .map((/** @type {any} */ section) => section.$children[0].$id);
/**
 * What a section heading's tooltip says, which hangs from its words
 * @param {Panel} panel
 * @param {string} section one of Section
 */
function headingTip(panel, section) {
  panel.hints.shown = headingId(section);
  return texts(byId(draw(panel), fill(ElementId.SECTION_WORDS, { section })).$children.at(-1).$content);
}

test("each section lists its cards under a heading with its count, the most urgent section first", () => {
  storeRead(samples(NOW).pulls);
  const drawn = draw(new Panel({}));
  assert.deepEqual(headings(drawn), [Section.NEEDS, Section.READY, Section.APPROVAL, Section.WAITING].map(headingId));
  const needs = texts(byId(drawn, headingId(Section.NEEDS)));
  assert.equal(needs[0], "Needs you");
  assert.ok(Number(needs[1]) > 0);
  assert.ok(cardIds(drawn).length > 0);
  for (const card of cardIds(drawn)) {
    const key = card.slice(idStart(ElementId.CARD).length);
    const gates = ids(byId(drawn, card)).filter((id) => id.startsWith(idStart(ElementId.GATE, { key })));
    assert.equal(gates.length, 4, card);
  }
});

test("a click on a section's heading folds it, and another opens it", () => {
  storeRead([githubPull()]);
  const panel = new Panel({});
  assert.equal(cardIds(draw(panel)).length, 1);
  assert.deepEqual(headingTip(panel, Section.READY), ["Hide ready to merge"]);
  fire(byId(draw(panel), READY_HEADING), "on_click", {}, context);
  assert.deepEqual([cardIds(draw(panel)), context.notified], [[], 1]);
  assert.deepEqual(headingTip(panel, Section.READY), ["Show ready to merge"]);
  fire(byId(draw(panel), READY_HEADING), "on_click", {}, context);
  assert.equal(cardIds(draw(panel)).length, 1);
});

test("a section's heading brightens under the pointer, and a press on it hides its tooltip", () => {
  storeRead([githubPull()]);
  const panel = new Panel({});
  const drawn = draw(panel);
  const heading = byId(drawn, READY_HEADING);
  assert.equal(last(styled(heading, "hover"), "text_color"), THEME.foreground);
  fire(byId(drawn, fill(ElementId.SECTION_WORDS, { section: Section.READY })), "on_hover", true, context);
  panel.hints.shown = READY_HEADING;
  fire(heading, "on_mouse_down:left", {}, context);
  assert.deepEqual([panel.hints.shown, context.stopped], [null, 1]);
});

test("the first section has no line above it, and each next one a hairline", () => {
  storeRead([githubPull(), githubPull({ mergeable: "CONFLICTING" })]);
  const list = byId(draw(new Panel({})), ElementId.LIST);
  assert.deepEqual(list.$children.map((/** @type {any} */ section) => last(section, "border_t")), [undefined, 1]);
});

test("before the first read, three cards' shapes pulse", () => {
  assert.deepEqual(ids(draw(new Panel({}))).filter((id) => id.startsWith(idStart(ElementId.PLACEHOLDER))).length, 3);
});

test("with nothing assigned, the list says so and how to fill it", () => {
  storeRead([]);
  assert.deepEqual(texts(byId(draw(new Panel({})), ElementId.LIST)), ["No open pull/merge request assigned to you",
    "Assign yourself on one and it shows here, with what blocks it"]);
});

test("a read that failed with nothing to show says why, and one with cards keeps them", () => {
  storeRead([], { error: "gh is not signed in" });
  assert.deepEqual(texts(byId(draw(new Panel({})), ElementId.LIST)), ["Can't read your pull/merge requests",
    "gh is not signed in"]);
  storeRead([githubPull()], { error: "HTTP 502" });
  assert.equal(cardIds(draw(new Panel({}))).length, 1);
});

test("the R key reads the list again, and the reload button shows how the read ended", async () => {
  stub.exec = shell({ gh: failed("HTTP 502") });
  const panel = new Panel({});
  panel.keyDown(press("r", {}), context);
  assert.equal(panel.reloading.phase, Phase.BUSY);
  assert.equal(context.stopped, 1);
  await context.settle();
  context.wait(RELOAD_MIN_MS);
  assert.ok(recorded.executed.some(([tool]) => tool === "gh"));
  assert.equal(panel.reloading.phase, Phase.FAILED);
});

test("the L key shows the legend, and L again or Escape goes back to the cards", () => {
  storeRead([githubPull()]);
  const panel = new Panel({});
  panel.keyDown(press("l", {}), context);
  assert.ok(ids(draw(panel)).includes(ElementId.LEGEND));
  assert.ok(!ids(draw(panel)).includes(ElementId.LIST));
  panel.keyDown(press("l", {}), context);
  assert.equal(panel.legendShown, false);
  panel.keyDown(press("l", {}), context);
  panel.keyDown(press("escape", {}), context);
  assert.equal(panel.legendShown, false);
  assert.deepEqual([context.notified, context.stopped], [4, 4]);
});

test("Escape disarms an armed Merge button first, then hides the legend", () => {
  storeRead([githubPull()]);
  const panel = new Panel({});
  const merge = fill(ElementId.MERGE, { key: "example/storefront#118" });
  fire(byId(draw(panel), merge), "on_click", {}, context);
  panel.keyDown(press("l", {}), context);
  panel.keyDown(press("escape", {}), context);
  assert.deepEqual([panel.arming.isArmed(githubPull().url), panel.legendShown], [false, true]);
  panel.keyDown(press("escape", {}), context);
  assert.equal(panel.legendShown, false);
  assert.deepEqual(texts(byId(draw(panel), merge)), ["Merge"]);
  assert.equal(context.stopped, 3);
});

test("the panel leaves Herdr the keys it does not handle, and every key with a modifier", () => {
  const panel = new Panel({});
  panel.keyDown(press("escape", {}), context);
  panel.keyDown(press("x", {}), context);
  for (const held of ["control", "alt", "platform", "shift"]) panel.keyDown(press("l", { [held]: true }), context);
  panel.keyDown(press("l"), context);
  assert.equal(panel.legendShown, true, "a key with no modifiers listed is plain");
  assert.equal(context.stopped, 1);
});

test("the header's buttons reload and open the legend", () => {
  stub.exec = shell({ gh: failed("HTTP 502") });
  const panel = new Panel({});
  fire(byId(draw(panel), ElementId.LEGEND_BUTTON), "on_click", {}, context);
  assert.equal(panel.legendShown, true);
  fire(byId(draw(panel), ElementId.RELOAD), "on_click", {}, context);
  assert.equal(panel.reloading.phase, Phase.BUSY);
});

test("the panel takes the keyboard on a press, and its edge turns accent while it has it", () => {
  const panel = new Panel({}, context);
  const drawn = draw(panel);
  assert.deepEqual(calls(drawn, "track_focus"), [[panel.focus]]);
  fire(drawn, "on_mouse_down:left", {}, context);
  assert.equal(panel.focus.focused, 1);
  assert.equal(last(styled(drawn, "focus"), "border_color"), THEME.accent);
  assert.equal(last(drawn, "border_color"), THEME.border);
  assert.equal(last(drawn, "bg"), THEME.background);
});

test("without a context, the panel has no keyboard focus, and still answers keys", () => {
  const panel = new Panel({});
  const drawn = draw(panel);
  assert.equal(handles(drawn, "on_mouse_down:left"), false);
  assert.deepEqual(calls(drawn, "track_focus"), []);
  fire(drawn, "on_key_down", press("l", {}), context);
  assert.equal(panel.legendShown, true);
});

test("a bare panel sits on the side panel's background, rounded to the sheet's corner, with no edge at rest", () => {
  const drawn = draw(new Panel({ bare: true }, context));
  assert.deepEqual([last(drawn, "border_color"), last(drawn, "bg"), last(drawn, "rounded_r")], [CLEAR, undefined, 11]);
  assert.equal(last(styled(drawn, "focus"), "border_color"), THEME.accent);
});
