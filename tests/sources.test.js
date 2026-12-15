import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { MissingTool } from "../mods/pr-panel/cli.js";
import { PULLS_QUERY } from "../mods/pr-panel/lib/github.js";
import { GITLAB_QUERY } from "../mods/pr-panel/lib/gitlab.js";
import { Site, Tone } from "../mods/pr-panel/lib/model.js";
import { parseSettings } from "../mods/pr-panel/lib/settings.js";
import { failedGitlabJobs, learnDurations, readGithub, readGitlab, settle } from "../mods/pr-panel/sources.js";
import { clock } from "./fixtures/context.js";
import {
  MERGE_URL, NOW, PIPELINE_ID, PULL_URL, askedPerson, askedTeam, check, githubNode, githubPull, gitlabPull,
  mergeRequestNode, teamMembers,
} from "./fixtures/pulls.js";
import { failed, json, shell } from "./fixtures/shell.js";

const SETTINGS = parseSettings({});
const SEARCH = `gh api graphql -f query=${PULLS_QUERY}`;
const BEHIND = "gh api graphql -f query={ p";
const ASSIGNED = `glab api graphql -f query=${GITLAB_QUERY}`;
const THREADS = "glab api graphql -f query={ t";
const NOTE = `${MERGE_URL}#note_3`;
const MINUTE = 60_000;
const FORK = { url: `${PULL_URL}9`, headRepository: { nameWithOwner: "someone/storefront" } };
const PIPELINE = "https://gitlab.com/example/catalog/-/pipelines/9";

beforeEach(() => {
  reset();
  clock.start(NOW);
});
afterEach(() => clock.stop());

/**
 * GitHub's answer to the search
 * @param {unknown[]} nodes
 * @param {string | null} [login]
 */
const searched = (nodes, login = "joe") => json({ data: { viewer: { login }, search: { nodes } } });
/**
 * GitLab's answer to the merge requests assigned to you
 * @param {unknown[]} nodes
 * @param {string | null} [username]
 */
const assigned = (nodes, username = "joe") => json({ data: { currentUser: { username,
  assignedMergeRequests: { nodes } } } });
/** @param {number} behindBy */
const behindBy = (behindBy) => json({ data: { p0: { ref: { compare: { behindBy } } } } });

test("GitHub's search reads each pull request, then how far each own branch is behind its base", async () => {
  stub.exec = shell({ [SEARCH]: searched([githubNode(), null, { title: "an issue" }, githubNode(FORK)]),
    [BEHIND]: behindBy(2) });
  const reading = await readGithub(parseSettings({ search: "is:pr author:@me" }));
  assert.equal(reading.login, "joe");
  assert.deepEqual(reading.pulls.map((pull) => [pull.url, pull.behind]), [[PULL_URL, 2], [FORK.url, null]]);
  assert.deepEqual(recorded.executed[0][1].slice(-2), ["-f", "q=is:pr author:@me"]);
  assert.match(recorded.executed[1][1][3], /^query=\{ p0: repository/);
});

const TEAMS = "gh api graphql -f query={ t";
/** A fork, so nothing asks how far it is behind, that asks the Backend team and john-doe */
const BOTH = { ...FORK, reviewRequests: { nodes: [askedTeam("Backend"), askedPerson("john-doe")] } };

test("a person asked beside a team they are in is chased for it, once GitHub names the team's members", async () => {
  stub.exec = shell({ [SEARCH]: searched([githubNode(BOTH)]), [TEAMS]: json(teamMembers("john-doe")) });
  const { pulls, teams } = await readGithub(SETTINGS);
  assert.deepEqual([pulls[0].requested, pulls[0].teamsOf], [["john-doe"], { "john-doe": ["Backend"] }]);
  assert.deepEqual(teams, { at: NOW, members: { "example/backend": ["john-doe"] } });
  assert.match(recorded.executed[1][1][3], /^query=\{ t0: organization\(login: "example"\) \{ team\(slug: "backend"\)/);
});

test("the team and the person both stay to chase when GitHub will not name the team's members", async () => {
  stub.exec = shell({ [SEARCH]: searched([githubNode(BOTH)]),
    [TEAMS]: failed("Your token has not been granted the required scopes") });
  const { pulls, teams } = await readGithub(SETTINGS);
  assert.deepEqual([pulls[0].requested, pulls[0].teamsOf], [["Backend", "john-doe"], undefined]);
  assert.deepEqual(teams, { at: NOW, members: { "example/backend": [] } }, "not asked again for the hour");
});

test("a cache under an hour old that knows every team asked is used as it is, and not stored again", async () => {
  stub.exec = shell({ [SEARCH]: searched([githubNode(BOTH)]) });
  const cache = { at: NOW - 59 * MINUTE, members: { "example/backend": ["john-doe"], "example/gone": ["jane"] } };
  const { pulls, teams } = await readGithub(SETTINGS, cache);
  assert.deepEqual([pulls[0].requested, teams], [["john-doe"], undefined]);
  stub.exec = shell({ [SEARCH]: searched([githubNode(FORK)]) });
  assert.equal((await readGithub(SETTINGS, cache)).teams, undefined, "no team asked: nothing to read");
  assert.equal(recorded.executed.length, 2, "the searches alone");
});

test("every team asked is read again together once the cache is an hour old, or a team it lacks is asked", async () => {
  stub.exec = shell({ [SEARCH]: searched([githubNode(BOTH)]), [TEAMS]: json(teamMembers("john-doe")) });
  const read = { at: NOW, members: { "example/backend": ["john-doe"] } };
  const old = { at: NOW - 60 * MINUTE, members: { "example/backend": [] } };
  assert.deepEqual((await readGithub(SETTINGS, old)).teams, read);
  assert.deepEqual((await readGithub(SETTINGS, { at: NOW, members: { "example/mobile": [] } })).teams, read);
});

test("the behind counts stay unknown when GitHub cannot compare the branches", async () => {
  stub.exec = shell({ [SEARCH]: searched([githubNode()]), [BEHIND]: failed("Could not resolve to a Repository") });
  const { pulls } = await readGithub(SETTINGS);
  assert.equal(pulls[0].behind, null);
});

test("GitHub is not asked how far a fork is behind, nor anything with no pull request", async () => {
  stub.exec = shell({ [SEARCH]: searched([githubNode(FORK)]) });
  await readGithub(SETTINGS);
  stub.exec = shell({ [SEARCH]: json({}) });
  const empty = await readGithub(SETTINGS);
  assert.deepEqual([empty.pulls, empty.login], [[], null]);
  assert.equal(recorded.executed.length, 2, "one search each");
});

test("a failed search rejects, for the store to keep the last list", async () => {
  stub.exec = shell({ [SEARCH]: failed("HTTP 502") });
  await assert.rejects(readGithub(SETTINGS), { message: "HTTP 502" });
});

test("GitLab's merge requests are read, and the first open thread linked where there is one", async () => {
  const open = mergeRequestNode({ resolvableDiscussionsCount: 1 });
  const clean = mergeRequestNode({ iid: "492", webUrl: `${MERGE_URL}2` });
  stub.exec = shell({ [ASSIGNED]: assigned([open, null, { title: "no page" }, clean], "joe.lab"),
    [THREADS]: json({ data: { t0: { mergeRequest: { discussions: { nodes: [{ resolvable: true, resolved: false,
      notes: { nodes: [{ url: NOTE }] } }] } } } } }) });
  const reading = await readGitlab(SETTINGS);
  assert.equal(reading.login, "joe.lab");
  assert.deepEqual(reading.pulls.map((pull) => [pull.url, pull.firstThread]),
    [[MERGE_URL, NOTE], [`${MERGE_URL}2`, null]]);
  assert.match(recorded.executed[1][1][3], /^query=\{ t0: project/);
});

test("the threads stay unlinked when GitLab cannot tell, and are not asked with none open", async () => {
  stub.exec = shell({ [ASSIGNED]: assigned([mergeRequestNode({ resolvableDiscussionsCount: 1 })]),
    [THREADS]: failed("500 Internal Server Error") });
  assert.equal((await readGitlab(SETTINGS)).pulls[0].firstThread, null);
  stub.exec = shell({ [ASSIGNED]: assigned([mergeRequestNode()]) });
  await readGitlab(SETTINGS);
  assert.equal(recorded.executed.length, 3);
});

test("a self-managed GitLab is asked on its host, for the merge requests and their threads", async () => {
  const host = "glab api graphql --hostname gitlab.example.com -f query=";
  stub.exec = shell({ [`${host}${GITLAB_QUERY}`]: assigned([mergeRequestNode({ resolvableDiscussionsCount: 1 })]),
    [`${host}{ t`]: json({}) });
  await readGitlab(parseSettings({ gitlab_host: "gitlab.example.com" }));
  assert.deepEqual(recorded.executed.map(([, args]) => args.slice(2, 4)), [["--hostname", "gitlab.example.com"],
    ["--hostname", "gitlab.example.com"]]);
});

test("an answer with no user reads no merge request and no login", async () => {
  stub.exec = shell({ [ASSIGNED]: json({ data: { currentUser: null } }) });
  assert.deepEqual(await readGitlab(SETTINGS), { pulls: [], login: null });
});

test("a site read settles with no error", async () => {
  const reading = { pulls: [githubPull()], login: "joe" };
  assert.deepEqual(await settle(Promise.resolve(reading), Site.GITHUB, null), { ...reading, error: null,
    missing: false });
});

test("a site that fails keeps its own pull requests from the last read, and says why", async () => {
  const previous = { fetchedAt: NOW, login: "joe", pulls: [githubPull(), gitlabPull()], error: null };
  const settled = await settle(Promise.reject(new Error("401 Unauthorized")), Site.GITLAB, previous);
  assert.deepEqual(settled, { pulls: [previous.pulls[1]], login: null, error: "401 Unauthorized", missing: false });
  assert.deepEqual((await settle(Promise.reject(new Error("HTTP 502")), Site.GITHUB, null)).pulls, []);
});

test("a site whose tool is missing settles as missing, and anything thrown reads as its text", async () => {
  const missing = await settle(Promise.reject(new MissingTool("Install the GitHub CLI")), Site.GITHUB, null);
  assert.deepEqual([missing.missing, missing.error], [true, "Install the GitHub CLI"]);
  const odd = await settle(Promise.reject("timed out"), Site.GITHUB, null);
  assert.deepEqual([odd.missing, odd.error], [false, "timed out"]);
});

test("nothing is learned when no running workflow needs it, and the cache is kept as it is", async () => {
  const cache = { 7: { ms: 6 * MINUTE, at: NOW - MINUTE } };
  const pulls = [githubPull({}, { checks: [check({ tone: Tone.RUNNING })] }), githubPull()];
  assert.equal(await learnDurations(pulls, cache, SETTINGS), cache);
  assert.equal(recorded.executed.length, 0);
});

test("a GitHub workflow's length is the median of its last passed runs", async () => {
  const run = (/** @type {number} */ minutes) => ({ run_started_at: "2026-12-11T09:00:00Z",
    updated_at: new Date(Date.parse("2026-12-11T09:00:00Z") + minutes * MINUTE).toISOString() });
  stub.exec = shell({ "gh api repos/example/storefront/actions/workflows/7/runs?status=success&per_page=5":
    json({ workflow_runs: [run(5), run(7), run(6)] }) });
  const cache = { 8: { ms: MINUTE, at: NOW - MINUTE } };
  const pulls = [githubPull({}, { checks: [check({ tone: Tone.RUNNING })] })];
  assert.deepEqual(await learnDurations(pulls, cache, SETTINGS), { ...cache, 7: { ms: 6 * MINUTE, at: NOW } });
});

test("a GitLab project's pipeline length is the median of its last passed pipelines, asked in one query", async () => {
  stub.exec = shell({ "glab api graphql -f query={ d0": json({ data: {
    d0: { pipelines: { nodes: [{ duration: 300 }, { duration: 420 }, { duration: 360 }] } },
    d1: { pipelines: { nodes: [] } } } }) });
  const running = (/** @type {string} */ project) => gitlabPull({ project: { fullPath: project, path: "app" },
    headPipeline: { ...mergeRequestNode().headPipeline, status: "RUNNING" } });
  const learned = await learnDurations([running("example/catalog"), running("example/auth")], {}, SETTINGS);
  assert.deepEqual(learned, { "gitlab:example/catalog": { ms: 6 * MINUTE, at: NOW },
    "gitlab:example/auth": { ms: 0, at: NOW } });
  assert.equal(recorded.executed.length, 1);
});

test("a length the site cannot tell is stored as unknown, to try again later", async () => {
  stub.exec = shell({ gh: failed("HTTP 404"), glab: failed("500 Internal Server Error") });
  const pulls = [githubPull({}, { checks: [check({ tone: Tone.RUNNING })] }),
    gitlabPull({ headPipeline: { ...mergeRequestNode().headPipeline, status: "RUNNING" } })];
  assert.deepEqual(await learnDurations(pulls, {}, SETTINGS), { 7: { ms: 0, at: NOW },
    "gitlab:example/catalog": { ms: 0, at: NOW } });
  stub.exec = shell({ gh: json({ workflow_runs: [] }) });
  assert.deepEqual(await learnDurations(pulls.slice(0, 1), {}, SETTINGS), { 7: { ms: 0, at: NOW } });
});

test("a failed pipeline's jobs are read by the pipeline's id, each by its page", async () => {
  stub.exec = shell({ "glab api graphql -f query={ project": json({ data: { project: { pipeline: { jobs: { nodes: [
    { name: "rspec", webPath: "/example/catalog/-/jobs/31", allowFailure: false }] } } } } }) });
  const pull = gitlabPull({ headPipeline: { ...mergeRequestNode().headPipeline, status: "FAILED" } });
  assert.deepEqual(await failedGitlabJobs(pull, SETTINGS), { jobs: ["https://gitlab.com/example/catalog/-/jobs/31"],
    pipelines: [PIPELINE] });
  assert.ok(recorded.executed[0][1][3].includes(PIPELINE_ID));
});

test("the pipeline stands for its jobs when GitLab names none or cannot be asked", async () => {
  const pull = gitlabPull({ headPipeline: { ...mergeRequestNode().headPipeline, status: "FAILED" } });
  stub.exec = shell({ glab: json({ data: { project: null } }) });
  assert.deepEqual(await failedGitlabJobs(pull, SETTINGS), { jobs: [PIPELINE], pipelines: [PIPELINE] });
  stub.exec = shell({ glab: failed("500 Internal Server Error") });
  assert.deepEqual(await failedGitlabJobs(pull, SETTINGS), { jobs: [PIPELINE], pipelines: [PIPELINE] });
});

test("a merge request with no pipeline, or no pipeline id, has its pipelines tab instead, unasked", async () => {
  const none = gitlabPull({ headPipeline: null });
  assert.deepEqual(await failedGitlabJobs(none, SETTINGS), { jobs: [`${MERGE_URL}/pipelines`],
    pipelines: [`${MERGE_URL}/pipelines`] });
  const unnamed = gitlabPull({ headPipeline: { status: "FAILED", path: "/example/catalog/-/pipelines/9" } });
  assert.deepEqual(await failedGitlabJobs(unnamed, SETTINGS), { jobs: [PIPELINE], pipelines: [PIPELINE] });
  assert.equal(recorded.executed.length, 0);
});
