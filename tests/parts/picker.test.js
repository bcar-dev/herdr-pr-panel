import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { fill } from "../../mods/pr-panel/lib/format.js";
import { judge } from "../../mods/pr-panel/lib/gates.js";
import { Section, Work } from "../../mods/pr-panel/lib/model.js";
import { Cards } from "../../mods/pr-panel/parts/cards.js";
import { Hints } from "../../mods/pr-panel/parts/hints.js";
import { ElementId } from "../../mods/pr-panel/parts/ids.js";
import { Panel } from "../../mods/pr-panel/parts/panel.js";
import { Picker } from "../../mods/pr-panel/parts/picker.js";
import { Phase } from "../../mods/pr-panel/parts/reload.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, PULL_URL, askedPerson, askedTeam, githubPull } from "../fixtures/pulls.js";
import { failed, json, ok, shell } from "../fixtures/shell.js";
import { storeRead } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { byId, elements, fire, ids, last, styled, texts } from "../fixtures/tree.js";

const KEY = "example/storefront#118";
const SQUARE = fill(ElementId.GATE, { key: KEY, kind: "reviews" });
const PICKER = fill(ElementId.PICKER, { key: KEY });
const CANDIDATES = "gh api graphql -f query={ repository";
/** GitHub's answer to the candidates query: Max is suggested, Jane and Max can be assigned */
const SUGGESTED = json({ data: { repository: {
  pullRequest: { suggestedReviewers: [{ reviewer: { login: "max", name: "Max M" } }] },
  assignableUsers: { nodes: [{ login: "jane", name: "Jane Doe" }, { login: "max", name: "Max M" }] },
} } });
/** A pull request that asks Jane for a review */
const ASKING_JANE = { reviewDecision: "REVIEW_REQUIRED", latestOpinionatedReviews: { nodes: [] },
  reviewRequests: { nodes: [askedPerson("jane", "Jane Doe")] } };

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
});
afterEach(() => clock.stop());

/**
 * A card drawn by Cards with a picker, as the panel draws it
 * @param {Record<string, unknown>} [overrides] for the search node
 */
function picking(overrides = ASKING_JANE) {
  const picker = new Picker();
  const cards = new Cards(new Hints(), undefined, picker);
  const item = judge(githubPull(overrides), {}, NOW);
  const draw = () => {
    picker.begin();
    const drawn = /** @type {any} */ (cards.card(THEME, item, null, NOW));
    picker.end();
    return drawn;
  };
  return { picker, draw };
}

/**
 * What each row of the drawn picker says, its name then its login
 * @param {any} drawn
 */
function rows(drawn) {
  const list = byId(drawn, fill(ElementId.PICKER_LIST, { key: KEY }));
  return list.$children.filter((/** @type {any} */ child) => child.$id).map(texts);
}

/** @param {any} drawn @param {number} nth */
const row = (drawn, nth) => byId(drawn, fill(ElementId.PICKER_ROW, { key: KEY, nth: String(nth) }));
/** Whether a row is ticked as a reviewer asked @param {any} element */
const ticked = (element) => elements(element).some((node) => node.$kind === "svg");
/** @param {any} drawn */
const inputOf = (drawn) => elements(byId(drawn, PICKER)).find((node) => node.$kind === "Input").$args[0];

test("a click on the reviews square opens the picker under it, with the keyboard in its field", async () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED });
  const { picker, draw } = picking();
  assert.ok(!ids(draw()).includes(PICKER));
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  assert.equal(picker.isOpen(PULL_URL), true);
  const reading = draw();
  assert.ok(inputOf(reading).focused > 0);
  assert.deepEqual(texts(byId(reading, PICKER)).at(-1), "Reading who can review…");
  await context.settle();
  const drawn = draw();
  assert.deepEqual(rows(drawn), [["Jane Doe", "jane"], ["Max M", "max"]], "the reviewer asked, then the others");
  assert.deepEqual([ticked(row(drawn, 0)), ticked(row(drawn, 1))], [true, false]);
  assert.match(recorded.executed[0][1][3], /suggestedReviewers/);
});

test("the people come first by name, then a line, then the teams and bots by name", async () => {
  stub.exec = shell({ [CANDIDATES]: json({ data: { repository: { assignableUsers: { nodes: [
    { login: "zed", name: "" }, { login: "max", name: "Max M" }] } } } }) });
  const asking = [askedTeam("Web"), askedPerson("jane", "Jane Doe"), askedTeam("Backend")];
  const { draw } = picking({ ...ASKING_JANE, reviewRequests: { nodes: asking } });
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  await context.settle();
  const list = byId(draw(), fill(ElementId.PICKER_LIST, { key: KEY }));
  assert.deepEqual(list.$children.map((/** @type {any} */ child) => texts(child)[0] ?? "line"),
    ["Jane Doe", "Max M", "zed", "line", "Backend", "Web"]);
});

test("the status that waits on reviewers opens the picker too", () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED });
  const { picker, draw } = picking();
  fire(byId(draw(), fill(ElementId.STATUS, { key: KEY })), "on_click", {}, context);
  assert.equal(picker.isOpen(PULL_URL), true);
});

test("the field narrows the rows by name or login, and shows nothing when nobody matches", async () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED });
  const { draw } = picking();
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  await context.settle();
  const input = inputOf(draw());
  input.type("MA", context);
  assert.deepEqual(rows(draw()), [["Max M", "max"]]);
  input.type(" zoe ", context);
  assert.deepEqual(rows(draw()), []);
  assert.deepEqual(texts(byId(draw(), PICKER)), []);
  input.type("jane", context);
  assert.deepEqual(rows(draw()), [["Jane Doe", "jane"]]);
});

test("clicks ask and take off several reviewers, each shown at once, with the picker still open", async () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED, "gh pr edit": ok() });
  const { picker, draw } = picking();
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  await context.settle();
  assert.equal(last(styled(row(draw(), 1), "hover"), "bg"), THEME.hover);
  fire(row(draw(), 1), "on_click", {}, context);
  assert.equal(picker.isOpen(PULL_URL), true);
  const added = draw();
  assert.deepEqual(rows(added), [["Jane Doe", "jane"], ["Max M", "max"]]);
  assert.deepEqual([ticked(row(added, 0)), ticked(row(added, 1))], [true, true]);
  fire(row(added, 0), "on_click", {}, context);
  const removed = draw();
  assert.deepEqual(rows(removed), [["Jane Doe", "jane"], ["Max M", "max"]], "the rows stay in place");
  assert.deepEqual([ticked(row(removed, 0)), ticked(row(removed, 1))], [false, true]);
  await context.settle();
  const edits = recorded.executed.filter(([, args]) => args[1] === "edit").map(([, args]) => args.slice(3));
  assert.deepEqual(edits, [["--add-reviewer", "max"], ["--remove-reviewer", "jane"]]);
  picker.close(context);
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  await context.settle();
  assert.equal(recorded.executed.filter(([, args]) => args[3]?.includes("suggestedReviewers")).length, 1,
    "whom to suggest is read once");
});

test("a reviewer the site refuses to ask is unticked again", async () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED, "gh pr edit": failed("HTTP 422") });
  const { draw } = picking();
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  await context.settle();
  fire(row(draw(), 1), "on_click", {}, context);
  assert.equal(ticked(row(draw(), 1)), true);
  await context.settle();
  assert.equal(ticked(row(draw(), 1)), false);
});

test("Enter asks the first reviewer the field offers and empties it, never takes one off", async () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED, "gh pr edit": ok() });
  const { draw } = picking();
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  await context.settle();
  const input = inputOf(draw());
  input.type("ma", context);
  input.submit(context);
  assert.equal(input.value(), "");
  assert.deepEqual(rows(draw()), [["Jane Doe", "jane"], ["Max M", "max"]]);
  input.submit(context);
  await context.settle();
  const edits = recorded.executed.filter(([, args]) => args[1] === "edit").map(([, args]) => args.slice(3));
  assert.deepEqual(edits, [["--add-reviewer", "max"]], "nobody is left to ask");
});

test("when whom to suggest cannot be read, the picker says so", async () => {
  stub.exec = shell({ [CANDIDATES]: failed("HTTP 502") });
  const { draw } = picking({});
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  await context.settle();
  assert.deepEqual(texts(byId(draw(), PICKER)), ["Can't read who can review"]);
});

test("a press outside closes the picker, and the click on its square that pressed does not open it again", () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED });
  const { picker, draw } = picking();
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  const input = inputOf(draw());
  fire(byId(draw(), PICKER), "on_mouse_down_out", {}, context);
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  assert.equal(picker.isOpen(PULL_URL), false);
  assert.equal(input.released, true);
  context.wait(1000);
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  assert.equal(picker.isOpen(PULL_URL), true);
});

test("a press in the picker stays in it, so the panel keeps the keyboard in the field", () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED });
  const { draw } = picking();
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  fire(byId(draw(), PICKER), "on_mouse_down:left", {}, context);
  assert.equal(context.stopped, 1);
});

test("while the picker is open its field has the keys, and Escape closes it", () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED });
  storeRead([githubPull(ASKING_JANE)]);
  const panel = new Panel({});
  panel.folds.toggle(Section.APPROVAL);
  fire(byId(panel.render(THEME), SQUARE), "on_click", {}, context);
  for (const key of ["r", "l"]) panel.keyDown({ key, modifiers: {} }, context);
  assert.deepEqual([panel.reloading.phase, panel.legendShown, context.stopped], [Phase.IDLE, false, 0]);
  panel.keyDown({ key: "escape", modifiers: {} }, context);
  assert.deepEqual([panel.picker.opened, context.stopped], [null, 1]);
});

test("the picker closes once its card is no longer drawn", () => {
  stub.exec = shell({ [CANDIDATES]: SUGGESTED });
  storeRead([githubPull(ASKING_JANE)]);
  const panel = new Panel({});
  panel.folds.toggle(Section.APPROVAL);
  fire(byId(panel.render(THEME), SQUARE), "on_click", {}, context);
  panel.render(THEME);
  assert.equal(panel.picker.isOpen(PULL_URL), true);
  panel.folds.toggle(Section.APPROVAL);
  panel.render(THEME);
  assert.equal(panel.picker.opened, null);
});

test("the field takes the keyboard again once drawn, and with nobody to suggest the picker says so", async () => {
  stub.exec = shell({ [CANDIDATES]: json({ data: { repository: { assignableUsers: { nodes: [] } } } }) });
  const { draw } = picking({});
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  context.wait(1000);
  await context.settle();
  const drawn = draw();
  assert.equal(inputOf(drawn).focused, 2);
  assert.deepEqual(texts(byId(drawn, PICKER)), ["Nobody to suggest"]);
});

test("a person with no name shows by login alone, and Enter with nobody to ask does nothing", async () => {
  stub.exec = shell({ [CANDIDATES]: json({ data: { repository: {
    assignableUsers: { nodes: [{ login: "max", name: "" }] } } } }) });
  const { picker, draw } = picking();
  fire(byId(draw(), SQUARE), "on_click", {}, context);
  await context.settle();
  const input = inputOf(draw());
  assert.deepEqual(rows(draw()), [["Jane Doe", "jane"], ["max"]]);
  input.type("jane", context);
  input.submit(context);
  assert.equal(picker.isOpen(PULL_URL), true);
  assert.equal(recorded.executed.filter(([, args]) => args[1] === "edit").length, 0);
});

test("while the reviewers change, the reviews square shows the work and the status says it", () => {
  const cards = new Cards(new Hints(), undefined, new Picker());
  const drawn = /** @type {any} */ (cards.card(THEME, judge(githubPull(ASKING_JANE), {}, NOW), Work.REVIEWERS, NOW));
  assert.deepEqual(texts(byId(drawn, fill(ElementId.STATUS, { key: KEY }))), ["Changing the reviewers"]);
  const mark = elements(byId(drawn, SQUARE)).find((node) => node.$kind === "svg");
  assert.equal(mark.$args[0], "mods/pr-panel/icons/progress.svg");
});

test("a pull request stored before the picker existed has no reviewer to take off", () => {
  const pull = { ...githubPull(ASKING_JANE), reviewers: undefined };
  const opened = { pull, input: null, query: "", candidates: null, failed: false, changed: new Map() };
  assert.deepEqual(new Picker().rows(opened), []);
});
