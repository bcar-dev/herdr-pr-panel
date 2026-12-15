import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, sections, status, summary, turnedReady } from "../../mods/pr-panel/lib/gates.js";
import { Action, GateKind, Section, State, Tone } from "../../mods/pr-panel/lib/model.js";
import { samples } from "../../mods/pr-panel/lib/samples.js";
import {
  MERGE_URL, NOW, PULL_URL, check, checkRun, githubPull, gitlabPull, mergeRequestNode, withChecks,
} from "../fixtures/pulls.js";

const MINUTE = 60_000;
const RUN = "https://github.com/example/storefront/actions/runs/9";
const WAITING = { reviewDecision: "REVIEW_REQUIRED", latestOpinionatedReviews: { nodes: [] } };

/**
 * A GitHub pull request judged, from a search node with these overrides
 * @param {Record<string, unknown>} [overrides]
 * @param {Partial<Pull>} [read]
 * @param {Record<string, number>} [durations]
 */
const judged = (overrides = {}, read = {}, durations = {}) => judge(githubPull(overrides, read), durations, NOW);
/**
 * A GitLab merge request judged, from a node with these overrides
 * @param {Record<string, unknown>} [overrides]
 */
const judgedMerge = (overrides = {}) => judge(gitlabPull(overrides), {}, NOW);
/** @param {Judged} item @param {string} kind */
const gateOf = (item, kind) => /** @type {Gate} */ (item.gates.find((gate) => gate.kind === kind));
/** @param {Partial<Check>[]} checks */
const withRead = (checks) => ({ checks: checks.map((overrides) => check(overrides)) });

test("a card has four gates, in their columns' order", () => {
  assert.deepEqual(judged().gates.map((gate) => gate.kind),
    [GateKind.BRANCH, GateKind.CHECKS, GateKind.REVIEWS, GateKind.THREADS]);
});

test("a clean, approved pull request is ready to merge, and no gate blocks it", () => {
  const item = judged();
  assert.deepEqual([item.state, item.section, item.lit], [State.READY, Section.READY, -1]);
  assert.deepEqual(item.gates.map((gate) => gate.text), ["Up to date", "1/1", "Approved", "Resolved"]);
  assert.deepEqual(item.gates.map((gate) => gate.tip),
    ["Up to date with dev", "1 check passed", "Approved by joe", "All 1 thread resolved"]);
});

test("a conflict lights the branch gate and asks for an agent", () => {
  for (const overrides of [{ mergeable: "CONFLICTING" }, { mergeStateStatus: "DIRTY" }]) {
    const item = judged(overrides);
    assert.deepEqual([item.state, item.section, item.lit], [State.CONFLICT, Section.NEEDS, 0]);
    assert.deepEqual([item.gates[0].text, item.gates[0].action], ["Conflict", Action.FIX]);
    assert.equal(item.gates[0].tip, "Conflicts with dev\nClick to start an agent that rebases and resolves them");
  }
});

test("a branch behind its base asks for a rebase, with the count when GitHub gave it", () => {
  const counted = judged({}, { behind: 4 });
  assert.deepEqual([counted.state, counted.gates[0].text, counted.gates[0].action], [State.BEHIND, "Behind 4",
    Action.REBASE]);
  assert.equal(counted.gates[0].tip, "Behind dev by 4 commits\nClick to rebase it on GitHub");
  assert.equal(judged({}, { behind: 1 }).gates[0].tip, "Behind dev by 1 commit\nClick to rebase it on GitHub");
  const uncounted = judged({ mergeStateStatus: "BEHIND" });
  assert.deepEqual([uncounted.gates[0].text, uncounted.gates[0].tip], ["Behind",
    "Behind dev\nClick to rebase it on GitHub"]);
});

test("a branch the site is still checking waits on the site", () => {
  const item = judged({ mergeable: "UNKNOWN" });
  assert.deepEqual([item.state, item.gates[0].text, item.gates[0].action], [State.UNKNOWN, "Checking", null]);
  assert.equal(item.gates[0].tip, "GitHub is still checking whether it merges cleanly");
});

test("a pull request with no checks has nothing to wait on there", () => {
  const gate = judged({ commits: { nodes: [] } }).gates[1];
  assert.deepEqual([gate.tone, gate.text, gate.tip, gate.action], [Tone.NONE, "No checks", "No checks ran", null]);
});

test("passed checks count on GitHub and open the checks tab", () => {
  const gate = judged({ commits: withChecks([checkRun(), checkRun({ name: "lint" })]) }).gates[1];
  assert.deepEqual([gate.tone, gate.text, gate.tip, gate.url], [Tone.OK, "2/2", "2 checks passed",
    `${PULL_URL}/checks`]);
});

test("a passed pipeline on GitLab opens the pipeline, and says when a manual job is left", () => {
  const passed = gateOf(judgedMerge(), GateKind.CHECKS);
  assert.deepEqual([passed.text, passed.tip, passed.url], ["Passed", "The pipeline passed",
    "https://gitlab.com/example/catalog/-/pipelines/9"]);
  const manual = gateOf(judgedMerge({ headPipeline: { ...mergeRequestNode().headPipeline, status: "MANUAL" } }),
    GateKind.CHECKS);
  assert.equal(manual.tip, "The pipeline passed\nA manual job is left to run when you choose");
  const unlinked = gateOf(judgedMerge({ headPipeline: { status: "SUCCESS" } }), GateKind.CHECKS);
  assert.equal(unlinked.url, `${MERGE_URL}/pipelines`);
});

test("failed checks start an agent, naming the checks that failed", () => {
  const one = judged({}, withRead([{ tone: Tone.FAILED }, { name: "lint" }]));
  assert.deepEqual([one.state, one.lit, one.gates[1].text, one.gates[1].action], [State.FAILED, 1, "Failed",
    Action.PIPELINE]);
  assert.equal(one.gates[1].tip, "1 check failed: unit\nClick to start an agent that fixes it");
  assert.equal(one.gates[1].url, `${RUN}/job/31`);
  const many = judged({}, withRead([{ tone: Tone.FAILED, url: null }, { tone: Tone.FAILED, name: "lint" },
    { tone: Tone.FAILED, name: "e2e" }]));
  assert.equal(many.gates[1].tip, "3 checks failed: unit, lint and 1 more\nClick to start an agent that fixes them");
  assert.equal(many.gates[1].url, `${PULL_URL}/checks`, "the first failed check has no page");
});

test("running checks wait, with the time left from the workflow's median", () => {
  const read = withRead([{ tone: Tone.RUNNING, startedAt: "2026-12-11T11:58:00Z" }, { name: "lint" }]);
  const item = judged({}, read, { 7: 6 * MINUTE });
  assert.deepEqual([item.state, item.section, item.gates[1].text], [State.RUNNING, Section.WAITING, "4m left"]);
  assert.deepEqual([item.gates[1].tip, item.gates[1].action, item.gates[1].url], ["1 check running: unit",
    Action.OPEN, `${RUN}/job/31`]);
  assert.equal(judged({}, read).gates[1].text, "Running", "the time left is unknown");
  const unlinked = judged({}, withRead([{ tone: Tone.RUNNING, url: null }]));
  assert.equal(unlinked.gates[1].url, `${PULL_URL}/checks`);
});

test("a running pipeline on GitLab says it runs", () => {
  const gate = gateOf(judgedMerge({ headPipeline: { ...mergeRequestNode().headPipeline, status: "RUNNING" } }),
    GateKind.CHECKS);
  assert.deepEqual([gate.tone, gate.tip], [Tone.RUNNING, "The pipeline runs"]);
});

test("a conflict outranks failed checks, which keep their own tone", () => {
  const item = judged({ mergeable: "CONFLICTING" }, withRead([{ tone: Tone.FAILED }]));
  assert.equal(item.state, State.CONFLICT);
  assert.equal(item.gates[1].tone, Tone.FAILED);
});

test("changes requested name who asked, or a reviewer when the site does not say", () => {
  const named = judged({ reviewDecision: "CHANGES_REQUESTED",
    latestOpinionatedReviews: { nodes: [{ author: { login: "jane" }, state: "CHANGES_REQUESTED" }] } });
  assert.deepEqual([named.state, named.gates[2].text, named.gates[2].tip], [State.CHANGES, "Changes",
    "Changes requested by jane"]);
  const unnamed = judged({ reviewDecision: "CHANGES_REQUESTED", latestOpinionatedReviews: { nodes: [] } });
  assert.equal(unnamed.gates[2].tip, "Changes requested by a reviewer");
  const verdictOnly = judged({ reviewDecision: null,
    latestOpinionatedReviews: { nodes: [{ author: { login: "jane" }, state: "CHANGES_REQUESTED" }] } });
  assert.equal(verdictOnly.state, State.CHANGES);
});

test("an approval names who approved, or a reviewer when the site does not say", () => {
  assert.equal(judged().gates[2].tip, "Approved by joe");
  const unnamed = judged({ latestOpinionatedReviews: { nodes: [] } });
  assert.deepEqual([unnamed.gates[2].text, unnamed.gates[2].tip], ["Approved", "Approved by a reviewer"]);
  const verdictOnly = judged({ reviewDecision: null });
  assert.equal(verdictOnly.gates[2].text, "Approved");
});

test("a pull request nobody reviews and that needs no review has no review gate to pass", () => {
  const gate = judged({ reviewDecision: null, latestOpinionatedReviews: { nodes: [] } }).gates[2];
  assert.deepEqual([gate.tone, gate.text, gate.tip], [Tone.NONE, "No review", "No review asked or required"]);
});

test("a review asked of someone waits for approval, and names whom to chase", () => {
  const item = judged({ ...WAITING, reviewRequests: { nodes: [{ requestedReviewer: { login: "maxm" } }] } });
  assert.deepEqual([item.state, item.section], [State.WAITING, Section.APPROVAL]);
  assert.deepEqual([item.gates[2].text, item.gates[2].people], ["Waiting", ["maxm"]]);
  assert.equal(item.gates[2].tip, "Approval required\nChase maxm for a review");
});

test("the waiting tooltip says the approvals left, then who already approved", () => {
  const item = judged({ reviewDecision: "REVIEW_REQUIRED", baseRef: { branchProtectionRule:
    { requiredApprovingReviewCount: 2 } }, reviewRequests: { nodes: [{ requestedReviewer: { login: "jane" } },
    { requestedReviewer: { login: "max" } }] } });
  assert.equal(item.gates[2].tip, "1 approval left\nChase jane and max for a review\nApproved by joe");
});

test("a person asked who stands for a team asked is chased alone, with the team's name", () => {
  const item = judged({ reviewDecision: null, latestOpinionatedReviews: { nodes: [] } },
    { requested: ["john-doe", "jane"], teamsOf: { "john-doe": ["Backend"], jane: ["Backend", "Mobile"] } });
  assert.deepEqual(status(item), { text: "Waiting on", gate: 2, people: ["john-doe", "jane"] });
  assert.equal(item.gates[2].tip, "No approval required\nChase john-doe (Backend) and jane (Backend and Mobile) for a "
    + "review");
});

test("a review asked with no approval required still waits, and says so", () => {
  const item = judged({ reviewDecision: null, latestOpinionatedReviews: { nodes: [] },
    reviewRequests: { nodes: [{ requestedReviewer: { login: "jane" } }] } });
  assert.equal(item.gates[2].tip, "No approval required\nChase jane for a review");
});

test("a required review nobody was asked for asks you to ask someone", () => {
  const item = judged(WAITING);
  assert.deepEqual(item.gates[2].people, []);
  assert.equal(item.gates[2].tip, "Approval required\nNo reviewer yet: ask for a review");
});

test("open threads need you, and open the first thread or the files", () => {
  const threads = [{ isResolved: false }, { isResolved: false }, { isResolved: true }];
  const item = judged({ reviewThreads: { nodes: threads } });
  assert.deepEqual([item.state, item.gates[3].text, item.gates[3].url], [State.THREADS, "2 open", `${PULL_URL}/files`]);
  assert.equal(item.gates[3].tip, "2 unresolved threads\nClick to open the first");
  const linked = judged({}, { threads: { total: 1, open: 1 }, firstThread: `${PULL_URL}#discussion_r2` });
  assert.deepEqual([linked.gates[3].url, linked.gates[3].tip], [`${PULL_URL}#discussion_r2`,
    "1 unresolved thread\nClick to open the first"]);
});

test("resolved threads pass, and a pull request with none has nothing there", () => {
  const resolved = judged({ reviewThreads: { nodes: [{ isResolved: true }, { isResolved: true }] } }).gates[3];
  assert.deepEqual([resolved.tone, resolved.text, resolved.tip], [Tone.OK, "Resolved", "All 2 threads resolved"]);
  const none = judged({ reviewThreads: { nodes: [] } }).gates[3];
  assert.deepEqual([none.tone, none.text, none.tip], [Tone.NONE, "None", "No review threads"]);
});

test("a draft waits unless its branch needs you, and a rule of the branch blocks it otherwise", () => {
  const draft = judged({ isDraft: true, reviewThreads: { nodes: [{ isResolved: false }] } });
  assert.deepEqual([draft.state, draft.section], [State.THREADS, Section.WAITING]);
  assert.equal(judged({ isDraft: true }).state, State.DRAFT);
  assert.equal(judged({ isDraft: true, mergeable: "CONFLICTING" }).section, Section.NEEDS);
  assert.equal(judged({ isDraft: true, ...WAITING }).section, Section.WAITING, "a draft has no reviewer to chase");
  const blocked = judged({ mergeStateStatus: "BLOCKED" });
  assert.deepEqual([blocked.state, blocked.section, blocked.lit], [State.BLOCKED, Section.WAITING, -1]);
});

test("a card that waits on reviewers goes to the reviewers to chase, whatever else still runs", () => {
  const item = judged(WAITING, withRead([{ tone: Tone.RUNNING }]));
  assert.deepEqual([item.state, item.section, item.lit], [State.WAITING, Section.APPROVAL, 2]);
});

test("the status says what blocks the card, in its gate's words", () => {
  /** @param {Judged} item */
  const said = (item) => status(item).text;
  assert.equal(said(judged({ mergeable: "CONFLICTING" })), "Conflicts with dev");
  assert.equal(said(judged({}, { behind: 3 })), "3 commits behind dev");
  assert.equal(said(judged({ mergeStateStatus: "BEHIND" })), "Behind dev");
  assert.equal(said(judged({}, withRead([{ tone: Tone.FAILED }]))), "Checks failed");
  assert.equal(said(judgedMerge({ headPipeline: { status: "FAILED" } })), "Pipeline failed");
  assert.equal(said(judged({}, withRead([{ tone: Tone.RUNNING }]))), "Checks running");
  assert.equal(said(judged({}, withRead([{ tone: Tone.RUNNING }]), { 7: 6 * MINUTE })), "Checks running, 4m left");
  assert.equal(said(judged({ reviewDecision: "CHANGES_REQUESTED" })), "Changes requested");
  assert.equal(said(judged({}, { threads: { total: 1, open: 1 } })), "1 open thread");
  assert.equal(said(judged(WAITING)), "No reviewer yet");
  assert.equal(said(judged({ mergeable: "UNKNOWN" })), "Checking if it merges");
});

test("the status names the gate it is about, and the reviewers a review waits on", () => {
  const item = judged({ ...WAITING, reviewRequests: { nodes: [{ requestedReviewer: { login: "jane" } }] } });
  assert.deepEqual(status(item), { text: "Waiting on", gate: 2, people: ["jane"] });
  assert.deepEqual(status(judged({ mergeable: "CONFLICTING" })), { text: "Conflicts with dev", gate: 0 });
});

test("a card no gate blocks says it is ready, a draft or blocked by a rule", () => {
  assert.deepEqual(status(judged()), { text: "Ready to merge", gate: -1 });
  assert.deepEqual(status(judged({ isDraft: true })), { text: "Draft", gate: -1 });
  assert.deepEqual(status(judged({ mergeStateStatus: "BLOCKED" })),
    { text: "Blocked by a rule of the branch", gate: -1 });
});

test("no text a card shows keeps a slot unfilled", () => {
  const { pulls, durations } = samples(NOW);
  const items = [...pulls.map((pull) => judge(pull, durations, NOW)), judged({}, { behind: 2 }),
    judged({ mergeable: "UNKNOWN" }), judged({}, withRead([{ tone: Tone.FAILED }, { tone: Tone.FAILED }]))];
  for (const item of items) {
    const words = [...item.gates.flatMap((gate) => [gate.text, gate.tip]), status(item).text];
    for (const text of words) assert.doesNotMatch(text, /\{\w+\}/, `${item.pull.title}: ${text}`);
  }
});

test("sections order the most urgent first, then the most recently updated", () => {
  const older = judged({ mergeable: "CONFLICTING", updatedAt: "2026-12-10T10:00:00Z" });
  const newer = judged({ mergeable: "CONFLICTING", updatedAt: "2026-12-11T11:00:00Z" });
  const items = [judged(), older, judged({}, { behind: 2 }), newer, judged(WAITING)];
  const listed = sections(items);
  assert.deepEqual(listed.map((section) => [section.id, section.label]), [[Section.NEEDS, "Needs you"],
    [Section.READY, "Ready to merge"], [Section.APPROVAL, "Waiting for approval"]]);
  assert.deepEqual(listed[0].items, [newer, older, items[2]]);
  assert.deepEqual(sections([]), []);
});

test("the summary counts each section, with the most urgent state among what needs you", () => {
  const items = [judged(), judged({ mergeable: "CONFLICTING" }), judged({}, { behind: 2 }), judged(WAITING),
    judged({ isDraft: true })];
  const counts = summary(items);
  assert.deepEqual([counts.needs, counts.ready, counts.approval, counts.waiting, counts.top], [2, 1, 1, 1,
    State.CONFLICT]);
  assert.equal(counts.tip, "Pull/Merge requests:");
  assert.deepEqual(counts.rows, [{ label: "Needs you", count: 2 }, { label: "Ready to merge", count: 1 },
    { label: "Waiting for approval", count: 1 }, { label: "In progress", count: 1 }]);
});

test("the summary of nothing says nothing is assigned to you", () => {
  assert.deepEqual(summary([]), { needs: 0, ready: 0, approval: 0, waiting: 0, top: null, rows: [],
    tip: "No open pull/merge request assigned to you" });
});

test("the button glows for pull requests that turned ready since the last read, never at the first read", () => {
  assert.deepEqual(turnedReady(null, ["a", "b"]), []);
  assert.deepEqual(turnedReady(["a"], ["a", "b"]), ["b"]);
  assert.deepEqual(turnedReady(["a", "b"], ["a"]), []);
  assert.deepEqual(turnedReady([], ["a"]), ["a"], "ready again after a check ran anew");
});
