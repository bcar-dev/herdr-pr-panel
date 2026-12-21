import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { Palette } from "../../mods/pr-panel/config.js";
import { withAlpha } from "../../mods/pr-panel/lib/color.js";
import { faceColor } from "../../mods/pr-panel/lib/faces.js";
import { fill } from "../../mods/pr-panel/lib/format.js";
import { judge } from "../../mods/pr-panel/lib/gates.js";
import { Tone, Work } from "../../mods/pr-panel/lib/model.js";
import { Cards } from "../../mods/pr-panel/parts/cards.js";
import { Hints } from "../../mods/pr-panel/parts/hints.js";
import { ElementId, MORE_FACES } from "../../mods/pr-panel/parts/ids.js";
import { Emphasis, cardColor } from "../../mods/pr-panel/parts/look.js";
import { fakeContext } from "../fixtures/context.js";
import { NOW, PULL_URL, check, githubPull } from "../fixtures/pulls.js";
import { ok, shell } from "../fixtures/shell.js";
import { THEME } from "../fixtures/theme.js";
import { byId, elements, fire, handles, last, styled, texts, tipOf } from "../fixtures/tree.js";

const KEY = "example/storefront#118";
const CARD = fill(ElementId.CARD, { key: KEY });
const OPEN = fill(ElementId.OPEN, { key: KEY });
const STATUS = fill(ElementId.STATUS, { key: KEY });
/** @param {string} kind */
const gateId = (kind) => fill(ElementId.GATE, { key: KEY, kind });
/** @param {string} face its place, or MORE_FACES */
const faceId = (face) => fill(ElementId.FACE, { key: KEY, face });
const READY_EDGE = withAlpha(Palette.READY.dark, Emphasis.READY_EDGE);
const CLAUDE = Object.freeze({ key: "claude", installed: true, run: ["claude"] });

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  context = fakeContext();
});

/**
 * A card of a GitHub pull request, drawn by a fresh Cards
 * @param {Record<string, unknown>} [overrides] for the search node
 * @param {Partial<Pull>} [read] for the pull request read from it
 * @param {{ work?: string | null }} [options] the work under way on it
 */
function card(overrides = {}, read = {}, { work = null } = {}) {
  const hints = new Hints();
  const cards = new Cards(hints);
  const item = judge(githubPull(overrides, read), {}, NOW);
  const draw = () => /** @type {any} */ (cards.card(THEME, item, work, NOW));
  return { hints, cards, item, draw, drawn: draw() };
}
/** The color of the icon inside a control @param {any} control */
const iconOf = (control) => elements(control).find((element) => element.$kind === "svg");
/** Lets a spawned piece of work run, and what it started end */
async function settle() {
  await context.settle();
  await new Promise((resolve) => setImmediate(resolve));
}

test("a card's title line shows the repository, the number, the title and how long ago it changed", () => {
  const { drawn } = card();
  assert.equal(drawn.$id, CARD);
  assert.deepEqual(texts(byId(drawn, OPEN)), ["storefront", "#118", "Retry the payment webhooks", "2h"]);
});

test("the title line opens the pull request, and says on which site", async () => {
  stub.exec = shell({ open: ok() });
  const { hints, draw, drawn } = card();
  fire(byId(drawn, OPEN), "on_click", {}, context);
  await settle();
  assert.deepEqual(recorded.executed.map(([command, [url]]) => [command, url]), [["open", PULL_URL]]);
  assert.deepEqual(tipOf(hints, draw, OPEN), [`Open ${KEY} on GitHub`]);
});

test("a draft's title is dimmed, with a draft mark", () => {
  const title = byId(card({ isDraft: true }).drawn, OPEN);
  assert.deepEqual(texts(title), ["storefront", "#118", "Retry the payment webhooks", "Draft", "2h"]);
  assert.equal(last(title.$children[2], "text_color"), THEME.muted);
  assert.equal(last(byId(card().drawn, OPEN).$children[2], "text_color"), THEME.foreground);
});

test("a card ready to merge is edged in the ready color, and every card lifts under the pointer", () => {
  assert.equal(last(card().drawn, "border_color"), READY_EDGE);
  const blocked = card({ mergeable: "CONFLICTING" }).drawn;
  assert.equal(last(blocked, "border_color"), cardColor(THEME));
  assert.notEqual(last(styled(blocked, "hover"), "bg"), last(blocked, "bg"));
});

test("a card has a square per gate, each with its icon in the gate's color, and its words in the tooltip", () => {
  const { hints, draw, drawn } = card({ reviewDecision: null, latestOpinionatedReviews: { nodes: [] },
    reviewThreads: { nodes: [] } });
  const squares = ["branch", "checks", "reviews", "threads"].map((kind) => byId(drawn, gateId(kind)));
  assert.deepEqual(squares.map((square) => last(iconOf(square), "text_color")), [Palette.READY.dark, Palette.READY.dark,
    THEME.dim, THEME.dim], "passed gates are green and empty ones dim");
  assert.deepEqual(tipOf(hints, draw, gateId("branch")), ["Up to date with dev"]);
});

test("the gate that blocks the card is filled in its color, and the others keep a plain edge", () => {
  const { drawn } = card({ mergeable: "CONFLICTING" }, { checks: [check({ tone: Tone.FAILED })] });
  const branch = byId(drawn, gateId("branch"));
  assert.equal(last(branch, "bg"), withAlpha(Palette.CONFLICT.dark, Emphasis.LIT_FILL));
  assert.equal(last(branch, "border_color"), withAlpha(Palette.CONFLICT.dark, Emphasis.LIT_EDGE));
  const checks = byId(drawn, gateId("checks"));
  assert.deepEqual([last(checks, "bg"), last(checks, "border_color")], [undefined, THEME.border]);
  assert.equal(last(iconOf(checks), "text_color"), Palette.FAILED.dark, "it keeps its own color");
});

test("a running gate shows the progress mark", () => {
  const { drawn } = card({}, { checks: [check({ tone: Tone.RUNNING })] });
  const icon = iconOf(byId(drawn, gateId("checks")));
  assert.deepEqual([icon.$args[0], last(icon, "text_color")], ["mods/pr-panel/icons/progress.svg", THEME.accent]);
});

test("a gate whose check has no color of its own takes the muted text", () => {
  const { drawn } = card({ mergeable: "UNKNOWN" });
  assert.equal(last(iconOf(byId(drawn, gateId("branch"))), "text_color"), THEME.muted);
});

test("a click on a behind branch rebases it", async () => {
  stub.exec = shell({ "gh pr update-branch": ok() });
  const { drawn } = card({}, { behind: 2 });
  const square = byId(drawn, gateId("branch"));
  assert.equal(last(styled(square, "hover"), "border_color"), Palette.BEHIND.dark);
  fire(square, "on_click", {}, context);
  await settle();
  assert.equal(recorded.notified[0].title, "Rebased storefront#118 on dev");
});

test("a click on a conflict, or on failed checks, starts an agent on the branch", async () => {
  stub.knownAgents = async () => [CLAUDE];
  stub.exec = shell({ "gh repo clone": ok(), git: ok() });
  fire(byId(card({ mergeable: "CONFLICTING" }).drawn, gateId("branch")), "on_click", {}, context);
  fire(byId(card({}, { checks: [check({ tone: Tone.FAILED })] }).drawn, gateId("checks")), "on_click", {}, context);
  await settle();
  assert.deepEqual(recorded.ran.map(([command, space]) => [command, space.tab]), [["space.new", "conflicts"],
    ["space.new", "pipeline"]]);
});

test("open threads, and running or passed checks, open no page and take no click", () => {
  const threads = card({}, { threads: { total: 1, open: 1 } }).drawn;
  assert.equal(handles(byId(threads, gateId("threads")), "on_click"), false);
  assert.equal(handles(byId(threads, gateId("checks")), "on_click"), false, "passed checks");
  const running = card({}, { checks: [check({ tone: Tone.RUNNING })] }).drawn;
  assert.equal(handles(byId(running, gateId("checks")), "on_click"), false);
});

test("a gate with work to do edges in its color under the pointer, or in the input's when it has none", () => {
  const { drawn } = card({}, { behind: 2 });
  assert.equal(last(styled(byId(drawn, gateId("branch")), "hover"), "border_color"), Palette.BEHIND.dark);
  assert.equal(last(styled(byId(drawn, gateId("reviews")), "hover"), "border_color"), THEME.input, "approved");
});

test("a gate with nothing to do takes no click", () => {
  const { drawn } = card({ mergeable: "UNKNOWN" });
  assert.equal(handles(byId(drawn, gateId("branch")), "on_click"), false);
  assert.equal(handles(byId(drawn, gateId("threads")), "on_click"), false);
});

test("work under way shows a still mark on its gate, takes no click there, and says it in the status", () => {
  const { hints, draw, drawn } = card({}, { behind: 2 }, { work: Work.REBASING });
  const square = byId(drawn, gateId("branch"));
  assert.deepEqual([iconOf(square).$args[0], last(iconOf(square), "text_color")], ["mods/pr-panel/icons/progress.svg",
    THEME.accent]);
  assert.equal(handles(square, "on_click"), false);
  assert.deepEqual(tipOf(hints, draw, gateId("branch")), ["Rebasing on GitHub"]);
  const status = byId(draw(), STATUS);
  assert.deepEqual([texts(status), last(status, "text_color"), handles(status, "on_click")], [["Rebasing on GitHub"],
    THEME.accent, false]);
});

test("an agent starting on failed checks marks the checks gate, not the branch", () => {
  const { drawn } = card({}, { checks: [check({ tone: Tone.FAILED })] }, { work: Work.PIPELINE_AGENT });
  assert.equal(last(iconOf(byId(drawn, gateId("checks"))), "text_color"), THEME.accent);
  assert.equal(last(iconOf(byId(drawn, gateId("branch"))), "text_color"), Palette.READY.dark);
  assert.deepEqual(texts(byId(drawn, STATUS)), ["Starting an agent"]);
});

test("a ready card's status says so in the ready color, and opens the pull request", async () => {
  stub.exec = shell({ open: ok() });
  const { hints, draw, drawn } = card();
  const status = byId(drawn, STATUS);
  assert.deepEqual([texts(status), last(status, "text_color")], [["Ready to merge"], Palette.READY.dark]);
  assert.deepEqual(tipOf(hints, draw, STATUS), ["Every gate passes", "Click to open it on GitHub"]);
  fire(status, "on_click", {}, context);
  await settle();
  assert.deepEqual(recorded.executed.map(([, [url]]) => url), [PULL_URL]);
});

test("a draft's status is muted, and its tooltip says it is a draft", () => {
  const { hints, draw, drawn } = card({ isDraft: true });
  assert.equal(last(byId(drawn, STATUS), "text_color"), THEME.muted);
  assert.deepEqual(tipOf(hints, draw, STATUS), ["Draft", "Click to open it on GitHub"]);
});

test("a blocked card's status takes its gate's color, tooltip and click", async () => {
  stub.exec = shell({ "gh pr update-branch": ok() });
  const { hints, draw, drawn } = card({}, { behind: 2 });
  const status = byId(drawn, STATUS);
  assert.deepEqual([texts(status), last(status, "text_color")], [["2 commits behind dev"], Palette.BEHIND.dark]);
  assert.deepEqual(tipOf(hints, draw, STATUS), ["Behind dev by 2 commits", "Click to rebase it on GitHub"]);
  fire(status, "on_click", {}, context);
  await settle();
  assert.equal(recorded.notified[0].title, "Rebased storefront#118 on dev");
});

test("a status about a gate with nothing to do takes no click", () => {
  const status = byId(card({ mergeable: "UNKNOWN" }).drawn, STATUS);
  assert.deepEqual([texts(status), handles(status, "on_click")], [["Checking if it merges"], false]);
});

test("a review waiting on people shows their initials in circles of their colors", () => {
  const { drawn } = card({ reviewDecision: "REVIEW_REQUIRED", latestOpinionatedReviews: { nodes: [] },
    reviewRequests: { nodes: [{ requestedReviewer: { login: "jane.doe", name: "Jane Doe" } },
      { requestedReviewer: { login: "max" } }] } });
  const circles = ["0", "1"].map((nth) => byId(drawn, faceId(nth)));
  assert.deepEqual(circles.map((circle) => texts(circle)[0]), ["JD", "M"]);
  assert.deepEqual(circles.map((circle) => last(circle, "bg")), [faceColor("Jane Doe"), faceColor("max")]);
  assert.deepEqual(circles.map((circle) => last(circle, "ml")), [undefined, -3], "each circle overlaps the one before");
  assert.deepEqual(texts(byId(drawn, STATUS))[0], "Waiting on");
});

test("past three reviewers, two circles show and a +N circle stands for the rest", () => {
  const people = ["joe", "mario", "jane", "max", "erika"].map((login) => ({ requestedReviewer: { login } }));
  const { drawn } = card({ reviewDecision: "REVIEW_REQUIRED", latestOpinionatedReviews: { nodes: [] },
    reviewRequests: { nodes: people } });
  const more = byId(drawn, faceId(MORE_FACES));
  assert.deepEqual([texts(more), last(more, "bg"), last(more, "ml")], [["+3"], THEME.selected, -3]);
  assert.throws(() => byId(drawn, faceId("2")));
});

test("a part drawn for the legend takes no click", () => {
  const cards = new Cards(new Hints());
  const item = judge(githubPull({}, { behind: 2 }), {}, NOW);
  const row = /** @type {any} */ (cards.gateRow(THEME, item, null, "legend", false));
  assert.ok(elements(row).every((element) => !handles(element, "on_click")));
  const ready = /** @type {any} */ (cards.status(THEME, judge(githubPull(), {}, NOW),
    { work: null, key: "legend", interactive: false }));
  assert.ok(elements(ready).every((element) => !handles(element, "on_click")));
});
