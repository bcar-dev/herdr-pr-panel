import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, status, summary } from "../../mods/pr-panel/lib/gates.js";
import {
  GITLAB_QUERY, failedJobsQuery, gitlabThreadsQuery, gitlabWorkflow, pipelineDurationsQuery, readFailedJobs,
  readGitlabThreads, readMergeRequest, readPipelineDurations, workflowProject,
} from "../../mods/pr-panel/lib/gitlab.js";
import { hostOf, projectUrl, reference } from "../../mods/pr-panel/lib/links.js";
import {
  Action, Decision, MergeState, Mergeable, Section, Site, State, Tone,
} from "../../mods/pr-panel/lib/model.js";
import {
  MERGE_SHA, MERGE_URL, NOW, PIPELINE_ID, githubPull, gitlabPull, mergeRequestNode,
} from "../fixtures/pulls.js";

/**
 * A merge request's head pipeline as GitLab answers it, with these overrides
 * @param {Record<string, unknown>} overrides
 */
const pipeline = (overrides) => ({ ...mergeRequestNode().headPipeline, ...overrides });
/**
 * A merge request's reviewer as GitLab answers them
 * @param {string} username
 * @param {string} reviewState
 * @param {string} [name]
 */
const reviewer = (username, reviewState, name) => ({ username, name, mergeRequestInteraction: { reviewState } });

test("the query asks for fifty open merge requests assigned to you, with what each gate needs", () => {
  assert.match(GITLAB_QUERY, /assignedMergeRequests\(state: opened, first: 50\)/);
  for (const field of ["detailedMergeStatus", "shouldBeRebased", "approvalsLeft", "resolvableDiscussionsCount",
    "headPipeline", "diffHeadSha", "canMerge"]) assert.ok(GITLAB_QUERY.includes(field), field);
});

test("a merge request keeps its head commit, and whether GitLab lets the user merge it", () => {
  const pull = gitlabPull();
  assert.deepEqual([pull.headSha, pull.canMerge, pull.mergeMethod], [MERGE_SHA, true, null]);
  const unread = gitlabPull({ diffHeadSha: undefined, userPermissions: undefined });
  assert.deepEqual([unread.headSha, unread.canMerge], [null, false]);
  assert.equal(gitlabPull({ userPermissions: { canMerge: false } }).canMerge, false);
});

test("a merge request reads in a pull request's shape, with its own number sign and pipeline", () => {
  const pull = gitlabPull();
  assert.equal(pull.site, Site.GITLAB);
  assert.equal(reference(pull), "!491");
  assert.deepEqual([pull.repo, pull.owner, pull.nameWithOwner, pull.base, pull.head], ["catalog", "example",
    "example/catalog", "dev", "back-7046"]);
  assert.deepEqual(pull.checks, [{ name: "pipeline", tone: Tone.OK,
    url: "https://gitlab.com/example/catalog/-/pipelines/9", startedAt: "2026-12-11T09:00:00Z",
    workflow: "gitlab:example/catalog", run: PIPELINE_ID, manual: false }]);
  assert.deepEqual([pull.fork, pull.draft, pull.firstThread, pull.behind], [false, false, null, null]);
  assert.equal(hostOf(pull), "gitlab.com");
  assert.equal(projectUrl(pull), "https://gitlab.com/example/catalog");
  const judged = judge(pull, {}, NOW);
  assert.deepEqual([judged.state, judged.section], [State.READY, Section.READY]);
  assert.deepEqual(judged.gates.map((gate) => gate.text), ["Up to date", "Passed", "Approved", "None"]);
});

test("a project in a subgroup is owned by the groups above it, and another source project is a fork", () => {
  const pull = gitlabPull({ project: { fullPath: "example/libraries/utils", path: "utils" }, sourceProjectId: 8 });
  assert.deepEqual([pull.owner, pull.repo, pull.fork], ["example/libraries", "utils", true]);
  assert.equal(gitlabPull({ draft: true }).draft, true);
});

test("a pipeline workflow names its project, and a GitHub workflow names none", () => {
  assert.equal(gitlabWorkflow("example/catalog"), "gitlab:example/catalog");
  assert.equal(workflowProject("gitlab:example/libraries/utils"), "example/libraries/utils");
  assert.equal(workflowProject("7"), null);
});

test("a pipeline's status gives its tone, and any status still going runs", () => {
  const tones = ["SUCCESS", "MANUAL", "SKIPPED", "CANCELED", "CANCELING", "FAILED", "RUNNING", "PENDING", "CREATED"]
    .map((status) => gitlabPull({ headPipeline: pipeline({ status }) }).checks[0].tone);
  assert.deepEqual(tones, [Tone.OK, Tone.OK, Tone.OK, Tone.OK, Tone.OK, Tone.FAILED, Tone.RUNNING, Tone.RUNNING,
    Tone.RUNNING]);
  assert.equal(gitlabPull({ headPipeline: pipeline({ status: "MANUAL" }) }).checks[0].manual, true);
});

test("a pipeline with no page, start or id reads with none, and a merge request with no pipeline has no check", () => {
  const [bare] = gitlabPull({ headPipeline: { status: "RUNNING", createdAt: "2026-12-11T11:00:00Z" } }).checks;
  assert.deepEqual([bare.url, bare.startedAt, bare.run], [null, "2026-12-11T11:00:00Z", null]);
  const [unstarted] = gitlabPull({ headPipeline: { status: "CREATED" } }).checks;
  assert.equal(unstarted.startedAt, null);
  const none = gitlabPull({ headPipeline: null });
  assert.deepEqual([none.checks, none.rollup], [[], null]);
});

test("a conflict is GitLab's conflicts flag or its merge status, else the branch merges", () => {
  assert.equal(gitlabPull({ conflicts: true }).mergeable, Mergeable.CONFLICTING);
  assert.equal(gitlabPull({ detailedMergeStatus: "CONFLICT" }).mergeable, Mergeable.CONFLICTING);
  assert.equal(gitlabPull({ detailedMergeStatus: "CHECKING" }).mergeable, Mergeable.MERGEABLE);
});

test("the branch is behind only when it needs a rebase, and blocked by a rule when GitLab says so", () => {
  assert.equal(gitlabPull({ shouldBeRebased: true }).mergeState, MergeState.BEHIND);
  assert.equal(gitlabPull({ detailedMergeStatus: "NEED_REBASE" }).mergeState, MergeState.BEHIND);
  assert.equal(gitlabPull({ detailedMergeStatus: "BLOCKED_STATUS" }).mergeState, MergeState.BLOCKED);
  assert.equal(gitlabPull().mergeState, MergeState.CLEAN);
});

test("the reviewers' states give the reviews and the decision", () => {
  const changes = gitlabPull({ reviewers: { nodes: [reviewer("jane", "REQUESTED_CHANGES"),
    reviewer("mario", "APPROVED")] } });
  assert.deepEqual(changes.reviews, [{ login: "jane", state: "CHANGES_REQUESTED" },
    { login: "mario", state: "APPROVED" }]);
  assert.equal(changes.reviewDecision, Decision.CHANGES_REQUESTED);
  assert.equal(gitlabPull({ detailedMergeStatus: "REQUESTED_CHANGES", reviewers: { nodes: [] } }).reviewDecision,
    Decision.CHANGES_REQUESTED);
  assert.equal(gitlabPull({ approvalsLeft: 1 }).reviewDecision, Decision.REVIEW_REQUIRED);
  assert.equal(gitlabPull().reviewDecision, Decision.APPROVED);
  assert.equal(gitlabPull({ reviewers: { nodes: [] } }).reviewDecision, null);
});

test("a merge request waits on its unreviewed reviewers when approvals are left, or when nobody approved yet", () => {
  const unreviewed = [reviewer("jane.doe", "UNREVIEWED", "Jane Doe"), { username: "max", name: "" }];
  assert.deepEqual(gitlabPull({ reviewers: { nodes: unreviewed } }).requested, ["Jane Doe", "max"]);
  const approved = [reviewer("mario", "APPROVED"), ...unreviewed];
  assert.deepEqual(gitlabPull({ reviewers: { nodes: approved } }).requested, []);
  assert.deepEqual(gitlabPull({ approvalsLeft: 1, reviewers: { nodes: approved } }).requested, ["Jane Doe", "max"]);
  assert.deepEqual(gitlabPull({ reviewers: null }).requested, []);
});

test("the approvals left are a number, and none when GitLab gives no count", () => {
  assert.equal(gitlabPull({ approvalsLeft: 2 }).approvalsLeft, 2);
  assert.equal(gitlabPull({ approvalsLeft: null }).approvalsLeft, 0);
});

test("waiting on approvals goes to its own section, naming whom to chase", () => {
  const judged = judge(gitlabPull({ approvalsLeft: 2, headPipeline: pipeline({ status: "RUNNING" }),
    reviewers: { nodes: [reviewer("erika", "UNREVIEWED")] } }), {}, NOW);
  assert.deepEqual([judged.section, judged.state, judged.lit], [Section.APPROVAL, State.WAITING, 2]);
  assert.equal(judged.gates[2].tip, "2 approvals left\nChase erika for a review");
  const nobody = judge(gitlabPull({ approvalsLeft: 1, reviewers: { nodes: [] } }), {}, NOW);
  assert.equal(nobody.gates[2].tip, "1 approval left\nNo reviewer yet: ask for a review");
  assert.deepEqual(summary([judged, nobody]).rows, [{ label: "Waiting for approval", count: 2 }]);
});

test("the groups or people of the approval rules left name whom the approvals wait on", () => {
  /**
   * @param {boolean} approved
   * @param {string[]} groups
   * @param {{ username: string, name?: string }[]} [users]
   */
  const rule = (approved, groups, users = []) => ({ approved, groups: { nodes: groups.map((name) => ({ name })) },
    users: { nodes: users } });
  const rules = [{ approved: false }, rule(false, []), rule(true, ["BackEnd"]), rule(false, ["platform", "BackEnd"]),
    rule(false, ["platform"], [{ username: "jane", name: "Jane Doe" }, { username: "max" }])];
  assert.ok(GITLAB_QUERY.includes("approvalState"));
  assert.deepEqual(gitlabPull({ approvalState: { rules } }).approvers, ["platform", "BackEnd", "Jane Doe", "max"]);
  assert.deepEqual(gitlabPull().approvers, []);
  const one = judge(gitlabPull({ approvalsLeft: 1, reviewers: { nodes: [reviewer("richard", "APPROVED")] },
    approvalState: { rules: [rule(true, ["BackEnd"]), rule(false, ["platform"])] } }), {}, NOW);
  assert.equal(one.gates[2].tip, "1 approval left from platform\nApproved by richard");
  assert.deepEqual(status(one), { text: "Needs platform", gate: 2 });
  const erika = { username: "erika",
    mergeRequestInteraction: { reviewState: "UNREVIEWED", applicableApprovalRules: [{ approved: false }] } };
  const chased = judge(gitlabPull({ approvalsLeft: 2, reviewers: { nodes: [erika] },
    approvalState: { rules: [rule(false, ["platform"]), rule(false, ["BackEnd"])] } }), {}, NOW);
  assert.equal(chased.gates[2].tip, "2 approvals left from platform and BackEnd\nChase erika for a review");
  assert.deepEqual(status(chased), { text: "Waiting on", gate: 2, people: ["erika"] });
});

test("approvals left chase only the reviewers who may approve a rule not approved yet, or anyone's rule", () => {
  /**
   * An unreviewed reviewer, with whether each rule they may approve is approved
   * @param {string} username
   * @param {boolean[]} rules
   */
  const eligible = (username, rules) => ({ username, mergeRequestInteraction: { reviewState: "UNREVIEWED",
    applicableApprovalRules: rules.map((approved) => ({ approved })) } });
  const platform = { approved: false, type: "CODE_OWNER", groups: { nodes: [{ name: "platform" }] } };
  const rules = [{ approved: true, type: "ANY_APPROVER" }, { approved: true, type: "CODE_OWNER" }, platform];
  const reviewers = { nodes: [reviewer("john", "APPROVED"), eligible("richard", [true]),
    eligible("fred", [true, false])] };
  assert.ok(GITLAB_QUERY.includes("applicableApprovalRules"));
  assert.deepEqual(gitlabPull({ approvalsLeft: 1, reviewers, approvalState: { rules } }).requested, ["fred"]);
  const anyone = [{ approved: false, type: "ANY_APPROVER" }, platform];
  assert.deepEqual(gitlabPull({ approvalsLeft: 1, reviewers, approvalState: { rules: anyone } }).requested,
    ["richard", "fred"]);
  const backend = judge(gitlabPull({ approvalsLeft: 1, approvalState: { rules },
    reviewers: { nodes: [reviewer("john", "APPROVED"), eligible("richard", [true])] } }), {}, NOW);
  assert.equal(backend.gates[2].tip, "1 approval left from platform\nApproved by john");
  assert.deepEqual(status(backend), { text: "Needs platform", gate: 2 });
});

test("a branch that needs a rebase is behind, a conflict wins, and a manual pipeline has passed", () => {
  const behind = judge(gitlabPull({ shouldBeRebased: true }), {}, NOW);
  assert.deepEqual([behind.state, behind.gates[0].text, behind.gates[0].tip], [State.BEHIND, "Behind",
    "Behind dev\nClick to rebase it on GitLab"]);
  assert.equal(judge(gitlabPull({ conflicts: true, shouldBeRebased: true }), {}, NOW).state, State.CONFLICT);
  const manual = judge(gitlabPull({ headPipeline: pipeline({ status: "MANUAL" }) }), {}, NOW);
  assert.deepEqual([manual.gates[1].text, manual.gates[1].icon], ["Passed", "passed"]);
  assert.equal(judge(gitlabPull({ headPipeline: pipeline({ status: "FAILED" }) }), {}, NOW).state, State.FAILED);
});

test("open threads come from GitLab's resolvable discussions, never under none", () => {
  const judged = judge(gitlabPull({ resolvableDiscussionsCount: 3, resolvedDiscussionsCount: 1 }), {}, NOW);
  assert.deepEqual([judged.state, judged.gates[3].text, judged.gates[3].url], [State.THREADS, "2 open", MERGE_URL]);
  assert.deepEqual(gitlabPull({ resolvableDiscussionsCount: 1, resolvedDiscussionsCount: 2 }).threads,
    { total: 1, open: 0 });
  assert.deepEqual(gitlabPull({ resolvableDiscussionsCount: null, resolvedDiscussionsCount: null }).threads,
    { total: 0, open: 0 });
});

test("the threads query asks the discussions of each merge request with an open thread, by alias", () => {
  const open = gitlabPull({ resolvableDiscussionsCount: 2, resolvedDiscussionsCount: 1 });
  const clean = gitlabPull({ iid: "492" });
  const hub = githubPull({}, { threads: { total: 1, open: 1 } });
  assert.equal(gitlabThreadsQuery([clean, hub, open]), '{ t2: project(fullPath: "example/catalog") { mergeRequest(iid:'
    + ' "491") { discussions(first: 100) { nodes { resolvable resolved notes(first: 1) { nodes { url } } } } } } }');
  assert.equal(gitlabThreadsQuery([clean, hub]), null);
});

test("the threads gate opens the first unresolved thread once it is known", () => {
  const open = gitlabPull({ resolvableDiscussionsCount: 2, resolvedDiscussionsCount: 1 });
  const clean = gitlabPull({ iid: "492" });
  readGitlabThreads([clean, open], { data: { t1: { mergeRequest: { discussions: { nodes: [
    { resolvable: false, resolved: false, notes: { nodes: [{ url: `${MERGE_URL}#note_1` }] } },
    { resolvable: true, resolved: true, notes: { nodes: [{ url: `${MERGE_URL}#note_2` }] } },
    { resolvable: true, resolved: false, notes: { nodes: [{ url: `${MERGE_URL}#note_3` }] } },
  ] } } } } });
  assert.equal(judge(open, {}, NOW).gates[3].url, `${MERGE_URL}#note_3`);
  assert.equal(clean.firstThread, null);
});

test("an open thread with no note links nothing, and an answer with no discussions changes nothing", () => {
  const open = gitlabPull({ resolvableDiscussionsCount: 1 }, { firstThread: `${MERGE_URL}#note_9` });
  readGitlabThreads([open], null);
  assert.equal(open.firstThread, `${MERGE_URL}#note_9`);
  readGitlabThreads([open], { data: { t0: { mergeRequest: { discussions: { nodes: [{ resolvable: true }] } } } } });
  assert.equal(open.firstThread, null);
});

test("a failed pipeline's jobs are asked by its id, and those allowed to fail are left out", () => {
  assert.equal(failedJobsQuery("example/catalog", PIPELINE_ID), '{ project(fullPath: "example/catalog") { pipeline(id:'
    + ' "gid://gitlab/Ci::Pipeline/9") { jobs(statuses: [FAILED]) { nodes { name webPath allowFailure } } } } }');
  const answer = { data: { project: { pipeline: { jobs: { nodes: [
    { name: "rspec", webPath: "/example/catalog/-/jobs/31", allowFailure: false },
    { name: "audit", webPath: "/example/catalog/-/jobs/32", allowFailure: true },
    { name: "lint", webPath: null, allowFailure: false },
  ] } } } } };
  assert.deepEqual(readFailedJobs(answer, "https://gitlab.com"),
    ["https://gitlab.com/example/catalog/-/jobs/31", "lint"]);
  assert.deepEqual(readFailedJobs({}, "https://gitlab.com"), []);
});

test("a failed pipeline starts an agent that fixes it", () => {
  const gate = judge(gitlabPull({ headPipeline: pipeline({ status: "FAILED" }) }), {}, NOW).gates[1];
  assert.deepEqual([gate.action, gate.tip],
    [Action.PIPELINE, "The pipeline failed\nClick to start an agent that fixes it"]);
});

test("each project's last passed pipelines are asked by alias, and their durations read back in order", () => {
  assert.equal(pipelineDurationsQuery(["example/catalog", "example/auth"], 5),
    '{ d0: project(fullPath: "example/catalog") { pipelines(status: SUCCESS, source: "merge_request_event", first: 5)'
    + ' { nodes { duration } } }\nd1: project(fullPath: "example/auth") { pipelines(status: SUCCESS, source:'
    + ' "merge_request_event", first: 5) { nodes { duration } } } }');
  const answer = { data: { d0: { pipelines: { nodes: [{ duration: 300 }, { duration: 420 }] } }, d1: null } };
  assert.deepEqual(readPipelineDurations(answer, ["example/catalog", "example/auth"]), [[300, 420], []]);
  assert.deepEqual(readPipelineDurations(null, ["example/catalog"]), [[]]);
});
