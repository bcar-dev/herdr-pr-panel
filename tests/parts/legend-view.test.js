import { test } from "node:test";
import assert from "node:assert/strict";
import { fill } from "../../mods/pr-panel/lib/format.js";
import { LEGEND } from "../../mods/pr-panel/lib/legend.js";
import { GateKind } from "../../mods/pr-panel/lib/model.js";
import { Cards } from "../../mods/pr-panel/parts/cards.js";
import { Hints } from "../../mods/pr-panel/parts/hints.js";
import { CardKey, ElementId, LegendSquare } from "../../mods/pr-panel/parts/ids.js";
import { legendView } from "../../mods/pr-panel/parts/legend-view.js";
import { NOW } from "../fixtures/pulls.js";
import { THEME } from "../fixtures/theme.js";
import { elements, handles, idStart, ids, texts } from "../fixtures/tree.js";

const drawn = /** @type {any} */ (legendView(THEME, new Cards(new Hints()), NOW));
const shown = texts(drawn);
/** The branch looks' rows, by their place */
const BRANCH_LOOK = fill(CardKey.LEGEND_LOOK, { kind: GateKind.BRANCH });
/**
 * The id of a branch look's square in the legend
 * @param {number} at the look's place
 * @param {string} square one of LegendSquare
 */
const branchSquare = (at, square) => fill(ElementId.GATE, { kind: GateKind.BRANCH,
  key: fill(CardKey.LEGEND_SQUARE, { look: fill(BRANCH_LOOK, { at: String(at) }), square }) });

test("the legend says what it shows, and which keys go back to the cards", () => {
  assert.equal(drawn.$id, ElementId.LEGEND);
  assert.ok(shown[0].startsWith("What the squares mean"));
  assert.deepEqual(shown.slice(1, 6), ["Press", "L", "or", "Esc", "to go back to your pull/merge requests"]);
});

test("the legend has a block for each gate with a row for each look, then the states no gate gives", () => {
  for (const gate of LEGEND) {
    assert.ok(shown.includes(gate.label), gate.label);
    for (const look of gate.looks) assert.ok(shown.includes(look.name), `${gate.label}: ${look.name}`);
  }
  assert.ok(shown.includes("When no gate blocks"));
  for (const status of ["Ready to merge", "Draft", "Blocked by a rule of the branch"]) {
    assert.ok(shown.includes(status), status);
  }
});

test("a look that never blocks says so, and one that blocks shows its square filled and the card's status", () => {
  const after = (/** @type {string} */ name) => shown[shown.indexOf(name) + 1];
  for (const name of ["Up to date", "No checks", "Passed", "None asked", "Approved", "None", "Resolved"]) {
    assert.equal(after(name), "Never blocks", name);
  }
  assert.deepEqual(["Conflict", "Behind", "Rebasing", "Failed", "Open"].map(after), ["Conflicts with dev",
    "3 commits behind dev", "Rebasing on GitHub", "Pipeline failed", "2 open threads"]);
  const branchSquares = ids(drawn).filter((id) => id.startsWith(idStart(ElementId.GATE, { key: BRANCH_LOOK })));
  assert.deepEqual(branchSquares.slice(0, 3), [branchSquare(0, LegendSquare.REST), branchSquare(1, LegendSquare.REST),
    branchSquare(1, LegendSquare.LIT)],
  "the conflict's square at rest then filled, and none filled for up to date");
});

test("nothing in the legend acts on a click, since its cards are samples", () => {
  assert.ok(elements(drawn).every((element) => !handles(element, "on_click")));
});
