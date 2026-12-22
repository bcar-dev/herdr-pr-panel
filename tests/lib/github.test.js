import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PULLS_QUERY, askedOf, behindQuery, candidatesQuery, failedGithubJobs, passedRunsPath, readBehind,
  readGithubCandidates, readPull, readTeams, runLengths, teamsQuery, teamsToRead, withTeams,
} from "../../mods/pr-panel/lib/github.js";
import { Site, Tone } from "../../mods/pr-panel/lib/model.js";
import {
  HEAD_SHA, PULL_URL, askedPerson, askedTeam, check, checkRun, githubNode, githubPull, withChecks,
} from "../fixtures/pulls.js";

const RUN = "https://github.com/example/storefront/actions/runs/9";

/**
 * The checks read from a pull request whose last commit has these contexts
 * @param {Record<string, unknown>[]} contexts
 */
const checksOf = (contexts) => readPull(githubNode({ commits: withChecks(contexts) })).checks;

test("the search asks for fifty pull requests with what each gate needs", () => {
  assert.match(PULLS_QUERY, /search\(query: \$q, type: ISSUE, first: 50\)/);
  for (const field of ["mergeStateStatus", "reviewDecision", "requiredApprovingReviewCount", "reviewThreads",
    "statusCheckRollup", "workflowRun", "headRefOid", "viewerPermission", "viewerDefaultMergeMethod"]) {
    assert.ok(PULLS_QUERY.includes(field), field);
  }
});

test("a search node reads as a pull request", () => {
  assert.deepEqual(readPull(githubNode()), {
    url: PULL_URL, number: 118, title: "Retry the payment webhooks", repo: "storefront", owner: "example",
    nameWithOwner: "example/storefront", fork: false, base: "dev", head: "feature-retry", draft: false,
    createdAt: "2026-12-09T12:00:00Z", updatedAt: "2026-12-11T10:00:00Z", mergeable: "MERGEABLE",
    mergeState: "CLEAN", reviewDecision: "APPROVED", reviews: [{ login: "joe", state: "APPROVED" }], requested: [],
    threads: { total: 1, open: 0 }, rollup: "SUCCESS",
    checks: [check({ startedAt: "2026-12-11T09:00:00Z" })], behind: null, site: Site.GITHUB, approvalsLeft: null,
    headSha: HEAD_SHA, canMerge: true, mergeMethod: "SQUASH", reviewers: [],
  });
});

test("the user may merge with write access or more, by GitHub's merge method for them on the repository", () => {
  /** @param {string | null} viewerPermission */
  const withPermission = (viewerPermission) => githubPull({ repository: { name: "storefront",
    nameWithOwner: "example/storefront", owner: { login: "example" }, viewerPermission } });
  for (const permission of ["ADMIN", "MAINTAIN", "WRITE"]) assert.equal(withPermission(permission).canMerge, true);
  for (const permission of ["TRIAGE", "READ", null]) assert.equal(withPermission(permission).canMerge, false);
  assert.equal(withPermission("WRITE").mergeMethod, null);
  assert.equal(githubPull({ headRefOid: undefined }).headSha, null);
});

test("a search node with nothing but its names reads with empty lists", () => {
  const { commits, reviewRequests, latestOpinionatedReviews, reviewThreads, headRepository, reviewDecision,
    ...bare } = githubNode({ isDraft: undefined });
  const pull = readPull(bare);
  assert.deepEqual([pull.checks, pull.requested, pull.reviews], [[], [], []]);
  assert.deepEqual([pull.rollup, pull.reviewDecision, pull.reviewers], [null, null, []]);
  assert.deepEqual(pull.threads, { total: 0, open: 0 });
  assert.equal(pull.draft, false);
});

test("a pull request whose branch is in another repository, or in a deleted one, is a fork", () => {
  assert.equal(githubPull({ headRepository: { nameWithOwner: "someone/storefront" } }).fork, true);
  assert.equal(githubPull({ headRepository: null }).fork, true);
  assert.equal(githubPull({ isDraft: true }).draft, true);
});

test("a check run's conclusion gives its tone, and a check run not completed runs", () => {
  const tones = ["SUCCESS", "NEUTRAL", "SKIPPED", "FAILURE", "TIMED_OUT", "ACTION_REQUIRED", "SOMETHING_NEW"]
    .map((conclusion) => checksOf([checkRun({ conclusion })])[0].tone);
  assert.deepEqual(tones, [Tone.OK, Tone.OK, Tone.OK, Tone.FAILED, Tone.FAILED, Tone.FAILED, Tone.UNKNOWN]);
  assert.equal(checksOf([checkRun({ status: "IN_PROGRESS", conclusion: null })])[0].tone, Tone.RUNNING);
  assert.equal(checksOf([checkRun({ status: "QUEUED", conclusion: null })])[0].tone, Tone.RUNNING);
});

test("a commit status reads as a check, its state giving its tone", () => {
  const status = { __typename: "StatusContext", context: "ci/deploy", targetUrl: "https://ci.example.com/41",
    createdAt: "2026-12-11T09:30:00Z" };
  const [pending, failed, odd] = checksOf([{ ...status, state: "PENDING" }, { ...status, state: "ERROR" },
    { ...status, state: "SOMETHING_NEW" }]);
  assert.deepEqual(pending, { name: "ci/deploy", tone: Tone.RUNNING, url: "https://ci.example.com/41",
    startedAt: "2026-12-11T09:30:00Z", workflow: null, run: null });
  assert.equal(failed.tone, Tone.FAILED);
  assert.equal(odd.tone, Tone.UNKNOWN);
});

test("a check with no name, page or start takes a plain name and no page", () => {
  const [bare] = checksOf([{ __typename: "CheckRun", status: "COMPLETED", conclusion: "SUCCESS" }]);
  assert.deepEqual(bare, { name: "check", tone: Tone.OK, url: null, startedAt: null, workflow: null, run: null });
});

test("a reviewer asked is named by their name, else their login, and a team by its name", () => {
  const pull = githubPull({ reviewRequests: { nodes: [
    { requestedReviewer: { login: "jane.doe", name: "Jane Doe" } },
    { requestedReviewer: { login: "max", name: "" } },
    { requestedReviewer: { name: "mobile-team" } },
    { requestedReviewer: null },
  ] } });
  assert.deepEqual(pull.requested, ["Jane Doe", "max", "mobile-team"]);
  assert.ok(PULLS_QUERY.includes("combinedSlug"));
});

/**
 * Whom a pull request asks, from these review requests
 * @param {unknown[]} nodes
 */
const askedIn = (nodes) => askedOf(githubNode({ reviewRequests: { nodes } }));

test("a person asked keeps their login in lower case and a team its org/slug, to tell who is in which team", () => {
  assert.deepEqual(askedIn([askedPerson("John-Doe"), askedTeam("Backend")]),
    [{ name: "John-Doe", login: "john-doe" }, { name: "Backend", team: "example/backend" }]);
});

test("only the teams asked beside a person are read, each once, by one alias per team", () => {
  const both = askedIn([askedPerson("john"), askedTeam("Backend"), askedTeam("Mobile")]);
  const again = askedIn([askedTeam("Backend"), askedPerson("jane")]);
  assert.deepEqual(teamsToRead([both, again, askedIn([askedTeam("Design")]), []]),
    ["example/backend", "example/mobile"]);
  assert.equal(teamsQuery([]), null);
  const query = teamsQuery(["example/backend", "example/mobile"]);
  assert.match(query, /^\{ t0: organization\(login: "example"\) \{ team\(slug: "backend"\) \{ members\(first: 100\)/);
  assert.match(query, /\nt1: organization\(login: "example"\) \{ team\(slug: "mobile"\)/);
});

test("a team's members read by login in lower case, and a team GitHub did not answer for is left out", () => {
  const answer = { data: { t0: { team: { members: { nodes: [{ login: "John-Doe" }, { login: "jane" }] } } },
    t1: { team: null } } };
  assert.deepEqual(readTeams(["example/backend", "example/gone", "example/third"], answer),
    { "example/backend": ["john-doe", "jane"] });
  assert.deepEqual(readTeams(["example/backend"], null), {});
});

test("a person asked beside a team they are in stands for it, and keeps its name", () => {
  const nodes = [askedTeam("Backend"), askedPerson("john-doe"), askedTeam("Mobile"), askedPerson("jane", "Jane Doe"),
    askedPerson("max")];
  const pull = githubPull({ reviewRequests: { nodes } });
  const asked = askedIn(nodes);
  const folded = withTeams(pull, asked, { "example/backend": ["john-doe", "jane"], "example/mobile": ["jane"] });
  assert.deepEqual(folded.requested, ["john-doe", "Jane Doe", "max"]);
  assert.deepEqual(folded.teamsOf, { "john-doe": ["Backend"], "Jane Doe": ["Backend", "Mobile"] });
  assert.equal(withTeams(pull, asked, { "example/backend": ["someone"] }), pull,
    "nobody asked is in the team: the team stays to chase");
  assert.equal(withTeams(pull, asked, {}), pull, "the members unknown: both stay");
});

test("a review whose author left keeps its verdict, by someone", () => {
  const pull = githubPull({ latestOpinionatedReviews: { nodes: [{ author: null, state: "CHANGES_REQUESTED" }] } });
  assert.deepEqual(pull.reviews, [{ login: "someone", state: "CHANGES_REQUESTED" }]);
});

test("the approvals left come from the branch's rule, and are unknown without one", () => {
  const rule = (/** @type {number} */ count) => ({ branchProtectionRule: { requiredApprovingReviewCount: count } });
  assert.equal(githubPull({ baseRef: rule(2) }).approvalsLeft, 1);
  assert.equal(githubPull({ baseRef: rule(1) }).approvalsLeft, 0);
  assert.equal(githubPull({ baseRef: rule(0) }).approvalsLeft, 0, "never under none");
  assert.equal(githubPull({ baseRef: { branchProtectionRule: null } }).approvalsLeft, null);
});

test("the open threads are counted", () => {
  const pull = githubPull({ reviewThreads: { nodes: [{ isResolved: true }, { isResolved: false },
    { isResolved: false }] } });
  assert.deepEqual(pull.threads, { total: 3, open: 2 });
});

test("the reviewers asked are kept with the id GitHub takes: a person's login, a team's org/slug", () => {
  const pull = githubPull({ reviewRequests: { nodes: [askedPerson("Jane", "Jane Doe"), askedPerson("max"),
    askedTeam("Backend")] } });
  assert.deepEqual(pull.reviewers, [{ name: "Jane Doe", id: "jane", group: false },
    { name: "max", id: "max", group: false }, { name: "Backend", id: "example/backend", group: true }]);
});

test("the picker's candidates are the people GitHub suggests, then the assignable ones, each once", () => {
  assert.equal(candidatesQuery(githubPull()), '{ repository(owner: "example", name: "storefront") {'
    + " pullRequest(number: 118) { suggestedReviewers { reviewer { login name } } }"
    + " assignableUsers(first: 100) { nodes { login name } } } }");
  const answer = { data: { repository: {
    pullRequest: { suggestedReviewers: [{ reviewer: { login: "max", name: "" } }, { reviewer: null }] },
    assignableUsers: { nodes: [{ login: "jane", name: "Jane Doe" }, { login: "max", name: "Max M" }, {}] },
  } } };
  assert.deepEqual(readGithubCandidates(answer), [{ name: "max", id: "max" }, { name: "Jane Doe", id: "jane" }]);
  assert.deepEqual(readGithubCandidates({}), []);
});

test("the behind query asks each own branch, by alias, and skips forks", () => {
  const own = githubPull();
  const fork = githubPull({ headRepository: { nameWithOwner: "someone/storefront" } });
  const query = behindQuery([fork, own]);
  assert.equal(query, '{ p1: repository(owner: "example", name: "storefront") { ref(qualifiedName: "refs/heads/dev")'
    + ' { compare(headRef: "refs/heads/feature-retry") { behindBy } } } }');
  assert.equal(behindQuery([fork]), null);
  assert.equal(behindQuery([]), null);
});

test("the behind counts read back by alias, leaving out the branches GitHub could not compare", () => {
  const pulls = [githubPull(), githubPull({ url: `${PULL_URL}0` }), githubPull({ url: `${PULL_URL}1` })];
  const answer = { data: { p0: { ref: { compare: { behindBy: 3 } } }, p1: { ref: null }, p2: { ref: { compare:
    { behindBy: 0 } } } } };
  assert.deepEqual(readBehind(pulls, answer), { [PULL_URL]: 3, [`${PULL_URL}1`]: 0 });
  assert.deepEqual(readBehind(pulls, null), {});
});

test("a failed job is named by its page, and its run by the run's page", () => {
  const pull = githubPull({}, { checks: [check({ tone: Tone.FAILED }), check({ tone: Tone.FAILED, name: "lint",
    url: `${RUN}/job/32` }), check({ name: "e2e" })] });
  assert.deepEqual(failedGithubJobs(pull), { jobs: [`${RUN}/job/31`, `${RUN}/job/32`], pipelines: [RUN] });
});

test("a failed check outside GitHub Actions is named by its page, else its name, else the checks tab", () => {
  const pull = githubPull({}, { checks: [check({ tone: Tone.FAILED, run: null, url: "https://ci.example.com/41" }),
    check({ tone: Tone.FAILED, run: null, url: null, name: "deploy" })] });
  assert.deepEqual(failedGithubJobs(pull), { jobs: ["https://ci.example.com/41", "deploy"],
    pipelines: ["https://ci.example.com/41", `${PULL_URL}/checks`] });
});

test("a workflow's passed runs are asked by REST, and each run's length is its end less its start", () => {
  assert.equal(passedRunsPath("example/storefront", "7", 5),
    "repos/example/storefront/actions/workflows/7/runs?status=success&per_page=5");
  const answer = { workflow_runs: [
    { run_started_at: "2026-12-11T09:00:00Z", created_at: "2026-12-11T08:00:00Z", updated_at: "2026-12-11T09:06:00Z" },
    { created_at: "2026-12-11T10:00:00Z", updated_at: "2026-12-11T10:04:00Z" },
  ] };
  assert.deepEqual(runLengths(answer), [6 * 60_000, 4 * 60_000]);
  assert.deepEqual(runLengths({}), []);
  assert.deepEqual(runLengths(null), []);
});
