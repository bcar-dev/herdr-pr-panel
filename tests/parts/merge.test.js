import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { Palette } from "../../mods/pr-panel/config.js";
import { withAlpha } from "../../mods/pr-panel/lib/color.js";
import { fill } from "../../mods/pr-panel/lib/format.js";
import { judge } from "../../mods/pr-panel/lib/gates.js";
import { Work } from "../../mods/pr-panel/lib/model.js";
import { Arming } from "../../mods/pr-panel/parts/arming.js";
import { Cards } from "../../mods/pr-panel/parts/cards.js";
import { Hints } from "../../mods/pr-panel/parts/hints.js";
import { ElementId } from "../../mods/pr-panel/parts/ids.js";
import { Emphasis } from "../../mods/pr-panel/parts/look.js";
import { fakeContext } from "../fixtures/context.js";
import { HEAD_SHA, NOW, PULL_URL, githubPull } from "../fixtures/pulls.js";
import { ok, shell } from "../fixtures/shell.js";
import { THEME } from "../fixtures/theme.js";
import { byId, calls, elements, fire, ids, last, styled, texts, tipOf } from "../fixtures/tree.js";

const KEY = "example/storefront#118";
const MERGE = fill(ElementId.MERGE, { key: KEY });
const STATUS = fill(ElementId.STATUS, { key: KEY });
const READY = Palette.READY.dark;

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  context = fakeContext();
});

/**
 * A GitHub pull request's card, drawn by Cards that can arm a Merge button
 * @param {Record<string, unknown>} [overrides] for the search node
 * @param {Partial<Pull>} [read] for the pull request read from it
 * @param {{ work?: string | null }} [options] the work under way on it
 */
function mergeCard(overrides = {}, read = {}, { work = null } = {}) {
  const hints = new Hints();
  const arming = new Arming();
  const cards = new Cards(hints, arming);
  const item = judge(githubPull(overrides, read), {}, NOW);
  const draw = () => /** @type {any} */ (cards.card(THEME, item, work, NOW));
  return { hints, arming, cards, draw, drawn: draw() };
}

/** @param {any} control */
const iconOf = (control) => elements(control).find((element) => element.$kind === "svg");

test("a ready card the user may merge has a Merge button in its status's place", () => {
  const { hints, draw, drawn } = mergeCard();
  const button = byId(drawn, MERGE);
  assert.deepEqual(texts(button), ["Merge"]);
  assert.equal(iconOf(button).$args[0], "mods/pr-panel/icons/git-merge.svg");
  assert.deepEqual([last(button, "text_color"), last(button, "bg")], [READY, withAlpha(READY, Emphasis.LIT_FILL)]);
  assert.equal(last(styled(button, "hover"), "border_color"), READY);
  assert.ok(!ids(drawn).includes(STATUS));
  assert.deepEqual(tipOf(hints, draw, MERGE),
    ["Every gate passes", "Click to merge into dev, then click again to confirm"]);
});

test("the first click arms the button, filled with the ready color and naming the base; the second merges",
  async () => {
    stub.exec = shell({ "gh pr merge": ok() });
    const { hints, arming, draw, drawn } = mergeCard();
    fire(byId(drawn, MERGE), "on_click", {}, context);
    assert.equal(arming.isArmed(PULL_URL), true);
    const armed = byId(draw(), MERGE);
    assert.deepEqual(texts(armed), ["Merge into dev?"]);
    assert.deepEqual([last(armed, "bg"), last(armed, "text_color")], [READY, THEME.background]);
    assert.equal(last(iconOf(armed), "text_color"), THEME.background);
    assert.deepEqual(tipOf(hints, draw, MERGE),
      ["Click again to merge into dev", "Esc, waiting or moving away cancels"]);
    assert.deepEqual(recorded.executed, []);
    fire(armed, "on_click", {}, context);
    await context.settle();
    assert.deepEqual(recorded.executed[0].slice(0, 2), ["gh", ["pr", "merge", PULL_URL, "--squash",
      "--match-head-commit", HEAD_SHA]]);
  });

test("an armed button names each card's own base, cut short on a narrow card, and the tooltip names it whole",
  async () => {
    const base = "back-7046-list-the-members-of-a-group-with-their-roles";
    const { hints, draw, drawn } = mergeCard({ baseRefName: base });
    fire(byId(drawn, MERGE), "on_click", {}, context);
    const armed = byId(draw(), MERGE);
    const label = elements(armed).find((element) => calls(element, "truncate").length);
    assert.deepEqual(texts(label), [`Merge into ${base}?`]);
    assert.ok(calls(armed, "min_w_0").length && !calls(armed, "flex_none").length, "the button may shrink");
    assert.deepEqual(tipOf(hints, draw, MERGE), [`Click again to merge into ${base}`,
      "Esc, waiting or moving away cancels"]);
  });

test("the pointer leaving an armed button disarms it, and leaving or entering it otherwise changes nothing", () => {
  const { arming, draw, drawn } = mergeCard();
  fire(byId(drawn, MERGE), "on_hover", false, context);
  fire(byId(drawn, MERGE), "on_click", {}, context);
  fire(byId(draw(), MERGE), "on_hover", true, context);
  assert.equal(arming.isArmed(PULL_URL), true);
  fire(byId(draw(), MERGE), "on_hover", false, context);
  assert.equal(arming.isArmed(PULL_URL), false);
  assert.deepEqual(texts(byId(draw(), MERGE)), ["Merge"]);
});

test("no Merge button without the right to merge, without the head commit read, or before every gate passes", () => {
  for (const [overrides, read] of [
    [{}, { canMerge: false }],
    [{}, { headSha: null }],
    [{ mergeStateStatus: "BEHIND" }, {}],
  ]) {
    const { drawn } = mergeCard(overrides, read);
    assert.ok(!ids(drawn).includes(MERGE));
    assert.ok(ids(drawn).includes(STATUS));
  }
});

test("while it merges, the card says so in place of the button, with its branch square marked", () => {
  const { hints, draw, drawn } = mergeCard({}, {}, { work: Work.MERGING });
  assert.ok(!ids(drawn).includes(MERGE));
  const status = byId(drawn, STATUS);
  assert.deepEqual([texts(status), last(status, "text_color")], [["Merging into dev"], THEME.accent]);
  assert.deepEqual(tipOf(hints, draw, STATUS), ["Merging into dev"]);
  const branch = byId(drawn, fill(ElementId.GATE, { key: KEY, kind: "branch" }));
  assert.equal(iconOf(branch).$args[0], "mods/pr-panel/icons/progress.svg");
  assert.equal(calls(branch, "on_click").length, 0);
});

test("a ready card drawn for the legend has its status, not a Merge button", () => {
  const cards = new Cards(new Hints(), new Arming());
  const status = /** @type {any} */ (cards.status(THEME, judge(githubPull(), {}, NOW),
    { work: null, key: "legend", interactive: false }));
  assert.deepEqual(texts(status), ["Ready to merge"]);
});
