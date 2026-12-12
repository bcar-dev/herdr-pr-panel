import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { Palette } from "../../mods/pr-panel/config.js";
import { Header, Shortcut } from "../../mods/pr-panel/parts/header.js";
import { Hints } from "../../mods/pr-panel/parts/hints.js";
import { ElementId } from "../../mods/pr-panel/parts/ids.js";
import { Phase } from "../../mods/pr-panel/parts/reload.js";
import { fakeContext } from "../fixtures/context.js";
import { NOW, githubPull, gitlabPull } from "../fixtures/pulls.js";
import { shell, ok } from "../fixtures/shell.js";
import { THEME } from "../fixtures/theme.js";
import { byId, elements, fire, ids, last, styled, texts, tipOf } from "../fixtures/tree.js";

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  context = fakeContext();
});

/**
 * A header, with what its buttons were asked to do
 * @param {{ phase?: string, legendShown?: boolean }} [state]
 */
function header({ phase = Phase.IDLE, legendShown = false } = {}) {
  const hints = new Hints();
  /** @type {string[]} */
  const asked = [];
  const made = new Header(hints, { reload: () => asked.push("reload"), legend: () => asked.push("legend") });
  /** @param {StoreData | null} current */
  const draw = (current) => {
    hints.begin();
    const drawn = /** @type {any} */ (made.render(THEME, current, { phase, legendShown }));
    hints.end();
    return drawn;
  };
  return { made, hints, asked, draw };
}

/**
 * A read with these pull requests
 * @param {Pull[]} pulls
 * @param {Partial<StoreData>} [read]
 * @return {StoreData}
 */
const read = (pulls, read = {}) => ({ fetchedAt: NOW, login: "joe", gitlabLogin: "joe", pulls, error: null, ...read });
/** The color of the icon inside a control @param {any} control */
const iconColor = (control) => last(elements(control).find((element) => element.$kind === "svg"), "text_color");

test("the header has the panel's name, then the legend's button and the reload button", () => {
  const { draw } = header();
  const drawn = draw(null);
  const controls = [ElementId.HOME, ElementId.ERROR, ElementId.LEGEND_BUTTON, ElementId.RELOAD];
  assert.deepEqual(ids(drawn).filter((id) => controls.includes(id)),
    [ElementId.HOME, ElementId.LEGEND_BUTTON, ElementId.RELOAD]);
  assert.ok(texts(byId(drawn, ElementId.HOME)).includes("Pull/Merge requests"));
});

test("the panel's name opens what is assigned to you on each site you have any on", async () => {
  stub.exec = shell({ open: ok() });
  const { draw } = header();
  const drawn = draw(read([githubPull(), gitlabPull()], { gitlabLogin: "erika" }));
  fire(byId(drawn, ElementId.HOME), "on_click", {}, context);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(recorded.executed.map(([, [url]]) => url), ["https://github.com/pulls/assigned",
    "https://gitlab.com/dashboard/merge_requests?assignee_username=erika"]);
});

test("the panel's name says where it opens what is assigned to you", () => {
  const { hints, draw } = header();
  const tip = (/** @type {StoreData | null} */ current) => tipOf(hints, () => draw(current), ElementId.HOME);
  assert.deepEqual(tip(null), ["Open your assigned pull requests on GitHub"]);
  assert.deepEqual(tip(read([gitlabPull()])), ["Open your assigned merge requests on GitLab"]);
  assert.deepEqual(tip(read([githubPull(), gitlabPull()])), ["Open what is assigned to you on GitHub and GitLab"]);
  assert.equal(last(styled(byId(draw(null), ElementId.HOME), "hover"), "bg"), THEME.hover);
});

test("a warning shows why the last read failed, while the cards of the read before still show", () => {
  const { hints, draw } = header();
  const failed = read([githubPull()], { error: "HTTP 502" });
  const mark = byId(draw(failed), ElementId.ERROR);
  assert.equal(iconColor(mark), Palette.BEHIND.dark);
  assert.deepEqual(tipOf(hints, () => draw(failed), ElementId.ERROR), ["Last read failed: HTTP 502"]);
  assert.ok(!ids(draw(read([], { error: "HTTP 502" }))).includes(ElementId.ERROR), "the list says it when it is empty");
  assert.ok(!ids(draw(read([githubPull()]))).includes(ElementId.ERROR));
});

test("the legend's button opens the legend, and goes back to the cards while it shows", () => {
  const { hints, asked, draw } = header();
  fire(byId(draw(null), ElementId.LEGEND_BUTTON), "on_click", {}, context);
  assert.deepEqual(asked, ["legend"]);
  assert.deepEqual(tipOf(hints, () => draw(null), ElementId.LEGEND_BUTTON), ["What the squares mean", Shortcut.LEGEND]);
  const shown = header({ legendShown: true });
  assert.deepEqual(tipOf(shown.hints, () => shown.draw(null), ElementId.LEGEND_BUTTON),
    ["Back to your pull/merge requests", Shortcut.LEGEND]);
  assert.equal(iconColor(byId(shown.draw(null), ElementId.LEGEND_BUTTON)), THEME.foreground, "its book is bright");
});

test("the reload button reloads, says its key, and shows the reload's phase", () => {
  const { hints, asked, draw } = header();
  fire(byId(draw(null), ElementId.RELOAD), "on_click", {}, context);
  assert.deepEqual(asked, ["reload"]);
  assert.deepEqual(tipOf(hints, () => draw(null), ElementId.RELOAD), ["Reload", Shortcut.RELOAD]);
  const busy = header({ phase: Phase.BUSY }).draw(null);
  assert.equal(iconColor(byId(busy, ElementId.RELOAD)), THEME.accent);
});

test("a press on a header button hides its tooltip and stays out of the panel", () => {
  const { hints, draw } = header();
  for (const id of [ElementId.LEGEND_BUTTON, ElementId.RELOAD]) {
    const button = byId(draw(null), id);
    fire(button, "on_hover", true, context);
    hints.shown = id;
    fire(button, "on_mouse_down:left", {}, context);
    assert.equal(hints.shown, null, id);
  }
  assert.equal(context.stopped, 2);
});

test("the pointer on a header button brightens its icon, drawing again only when that changes", () => {
  for (const id of [ElementId.LEGEND_BUTTON, ElementId.RELOAD]) {
    const { draw } = header();
    const button = byId(draw(null), id);
    assert.equal(iconColor(button), THEME.muted, id);
    const hovered = fakeContext();
    fire(button, "on_hover", true, hovered);
    fire(button, "on_hover", true, hovered);
    assert.equal(hovered.notified, 1, id);
    assert.equal(iconColor(byId(draw(null), id)), THEME.foreground, id);
    fire(button, "on_hover", false, hovered);
    assert.equal(hovered.notified, 2, id);
  }
});
