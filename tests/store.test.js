import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared, shared, stub } from "herdr";
import { FAST_REFRESH_MS, GH_TIMEOUT_MS, REFRESH_MS, TICK_MS } from "../mods/pr-panel/config.js";
import { PULLS_QUERY } from "../mods/pr-panel/lib/github.js";
import { GITLAB_QUERY } from "../mods/pr-panel/lib/gitlab.js";
import { Tone, Work } from "../mods/pr-panel/lib/model.js";
import { DEFAULTS } from "../mods/pr-panel/lib/settings.js";
import {
  data, durations, glowUntil, isDue, isFetching, readSettings, refresh, renewWork, setWork, work,
} from "../mods/pr-panel/store.js";
import { clock } from "./fixtures/context.js";
import {
  MERGE_URL, NOW, PULL_URL, askedPerson, askedTeam, check, githubNode, githubPull, gitlabPull, mergeRequestNode,
  teamMembers,
} from "./fixtures/pulls.js";
import { failed, json, shell } from "./fixtures/shell.js";
import { StoreKey, layoutWith, storeRead } from "./fixtures/store.js";

const SEARCH = `gh api graphql -f query=${PULLS_QUERY}`;
const ASSIGNED = `glab api graphql -f query=${GITLAB_QUERY}`;
const MISSING = new Error("ENOENT");
const SECOND = 1000;

beforeEach(() => {
  reset();
  clock.start(NOW);
});
afterEach(() => {
  setWork(PULL_URL, null);
  setWork(MERGE_URL, null);
  clock.stop();
});

/**
 * Moves the clock on by a number of ticks, renewing this copy's work marks on each, as the views' tick does
 * @param {number} ticks
 */
function tick(ticks) {
  for (let nth = 0; nth < ticks; nth += 1) {
    clock.advance(TICK_MS);
    renewWork();
  }
}

/**
 * Answers for both sites: GitHub's search finds these nodes and GitLab these merge requests. A site given an answer
 * of its own, such as an Error for a tool not installed, answers that. `more` answers other command lines first, such
 * as GitHub's later queries, which otherwise answer nothing
 * @param {{ github?: unknown, gitlab?: unknown, more?: Record<string, unknown> }} sites
 */
function sites({ github = [githubNode()], gitlab = [mergeRequestNode()], more = {} }) {
  return shell({
    [SEARCH]: Array.isArray(github) ? json({ data: { viewer: { login: "joe" }, search: { nodes: github } } }) : github,
    ...more,
    "gh api graphql": json({ data: {} }),
    [ASSIGNED]: Array.isArray(gitlab) ? json({ data: { currentUser: { username: "joe.lab",
      assignedMergeRequests: { nodes: gitlab } } } }) : gitlab,
  });
}

test("before the first read, there is no data, no duration, no work and no glow", () => {
  assert.deepEqual([data(), durations(), work(), glowUntil()], [null, {}, {}, 0]);
});

test("work under way is kept by url until it is done", () => {
  setWork(PULL_URL, Work.REBASING);
  setWork(MERGE_URL, Work.PIPELINE_AGENT);
  assert.deepEqual(work(), { [PULL_URL]: Work.REBASING, [MERGE_URL]: Work.PIPELINE_AGENT });
  setWork(PULL_URL, null);
  assert.deepEqual(work(), { [MERGE_URL]: Work.PIPELINE_AGENT });
});

test("the durations are each workflow's learned length, without when it was learned", () => {
  setShared(StoreKey.DURATIONS, { 7: { ms: 60_000, at: NOW } });
  assert.deepEqual(durations(), { 7: 60_000 });
});

test("the settings come from the panel block's props, or are the defaults without the block", () => {
  stub.layout = () => layoutWith({ search: "is:pr author:@me", gitlab: false });
  assert.deepEqual([readSettings().search, readSettings().gitlab], ["is:pr author:@me", false]);
  stub.layout = () => ({ id: "root", children: [{ id: "pull-requests" }] });
  assert.deepEqual(readSettings(), { ...DEFAULTS });
});

test("another copy is reading until it marks the end, or until its read is twice the tool's timeout old", () => {
  assert.equal(isFetching(), false);
  setShared(StoreKey.FETCHING, NOW);
  assert.equal(isFetching(), true);
  clock.advance(2 * GH_TIMEOUT_MS - 1);
  assert.equal(isFetching(), true);
  clock.advance(1);
  assert.equal(isFetching(), false);
});

test("the list is due at first, then once it is a minute old", () => {
  assert.equal(isDue(), true);
  storeRead([githubPull()]);
  clock.advance(REFRESH_MS - 1);
  assert.equal(isDue(), false);
  clock.advance(1);
  assert.equal(isDue(), true);
});

test("the list is due sooner while a check runs or work is under way", () => {
  storeRead([githubPull({}, { checks: [check({ tone: Tone.RUNNING })] })]);
  clock.advance(FAST_REFRESH_MS);
  assert.equal(isDue(), true);
  storeRead([githubPull()], { fetchedAt: NOW + FAST_REFRESH_MS });
  setWork(PULL_URL, Work.REBASING);
  tick(FAST_REFRESH_MS / TICK_MS);
  assert.equal(isDue(), true);
});

test("the work this copy has under way stays shown for as long as it runs, renewed on each tick", () => {
  setWork(PULL_URL, Work.REBASING);
  tick(12);
  assert.deepEqual(work(), { [PULL_URL]: Work.REBASING });
  setWork(PULL_URL, null);
  tick(1);
  assert.deepEqual(work(), {});
});

test("a mark that stops being renewed, as when Herdr quit during the work, ends three ticks later", () => {
  setShared(StoreKey.WORK, { [PULL_URL]: { what: Work.REBASING, at: NOW } });
  clock.advance(3 * TICK_MS - 1);
  assert.deepEqual(work(), { [PULL_URL]: Work.REBASING });
  clock.advance(1);
  assert.deepEqual(work(), {});
  storeRead([githubPull()], { fetchedAt: Date.now() });
  clock.advance(FAST_REFRESH_MS);
  assert.equal(isDue(), false, "an ended mark no longer reads the list sooner");
});

test("a mark stored without its time, by an older version of the mod, counts as ended", () => {
  setShared(StoreKey.WORK, { [PULL_URL]: Work.REBASING, [MERGE_URL]: null });
  assert.deepEqual(work(), {});
});

test("renewing keeps another copy's marks as they are, and writes nothing while this copy has no work", () => {
  const other = { [MERGE_URL]: { what: Work.PIPELINE_AGENT, at: NOW } };
  setShared(StoreKey.WORK, other);
  renewWork();
  assert.equal(shared(StoreKey.WORK), other);
  setWork(PULL_URL, Work.REBASING);
  clock.advance(TICK_MS);
  renewWork();
  assert.deepEqual(shared(StoreKey.WORK), {
    [MERGE_URL]: { what: Work.PIPELINE_AGENT, at: NOW },
    [PULL_URL]: { what: Work.REBASING, at: NOW + TICK_MS },
  });
});

test("a refresh reads both sites and stores their pull requests, with each site's login", async () => {
  stub.exec = sites({});
  await refresh();
  const read = data();
  assert.deepEqual(read?.pulls.map((pull) => pull.url), [PULL_URL, MERGE_URL]);
  assert.deepEqual([read?.login, read?.gitlabLogin, read?.error, read?.failedOnce, read?.fetchedAt],
    ["joe", "joe.lab", null, false, NOW]);
  assert.equal(isFetching(), false, "the read marks its end");
});

test("a refresh is skipped while another copy reads, even when forced", async () => {
  setShared(StoreKey.FETCHING, NOW);
  await refresh(true);
  assert.deepEqual([recorded.executed, data()], [[], null]);
});

test("without force, a refresh waits until the list is due and Herdr's window shows", async () => {
  stub.exec = sites({});
  storeRead([]);
  await refresh();
  assert.equal(recorded.executed.length, 0, "the list is fresh");
  clock.advance(REFRESH_MS);
  stub.window = () => ({ platform: "darwin", visible: false });
  await refresh();
  assert.equal(recorded.executed.length, 0, "the window is hidden");
  await refresh(true);
  assert.equal(data()?.pulls.length, 2, "a forced refresh reads anyway");
});

test("a refresh reads with no window to ask", async () => {
  stub.exec = sites({});
  stub.window = () => null;
  await refresh();
  assert.equal(data()?.pulls.length, 2);
});

test("GitLab is not read when the settings turn it off, and its login stays the last known", async () => {
  stub.layout = () => layoutWith({ gitlab: false });
  stub.exec = sites({});
  storeRead([], { fetchedAt: 0, gitlabLogin: "joe.lab" });
  await refresh();
  assert.ok(recorded.executed.every(([tool]) => tool === "gh"));
  assert.deepEqual([data()?.pulls.map((pull) => pull.url), data()?.gitlabLogin, data()?.error], [[PULL_URL],
    "joe.lab", null]);
});

test("a site that fails keeps its last pull requests, and the panel says why", async () => {
  storeRead([githubPull(), gitlabPull()], { fetchedAt: 0, login: "joe", gitlabLogin: "joe.lab" });
  stub.exec = sites({ github: [], gitlab: failed("401 Unauthorized") });
  await refresh();
  assert.deepEqual(data()?.pulls.map((pull) => pull.url), [MERGE_URL]);
  assert.deepEqual([data()?.error, data()?.gitlabLogin, data()?.failedOnce], ["401 Unauthorized", "joe.lab", false]);
});

test("the failures of both sites are joined", async () => {
  stub.exec = sites({ github: failed("HTTP 502"), gitlab: failed("401 Unauthorized") });
  await refresh();
  assert.deepEqual([data()?.error, data()?.login, data()?.gitlabLogin], ["HTTP 502. 401 Unauthorized", null, null]);
  assert.equal(data()?.failedOnce, true, "the first read failed");
});

test("a site whose tool is not installed is left out, unless neither is installed", async () => {
  stub.exec = sites({ gitlab: MISSING });
  await refresh(true);
  assert.equal(data()?.error, null);
  stub.exec = sites({ github: MISSING, gitlab: MISSING });
  await refresh(true);
  assert.equal(data()?.error, "Install the GitHub CLI (gh), then run gh auth login");
  stub.layout = () => layoutWith({ gitlab: false });
  await refresh(true);
  assert.equal(data()?.error, "Install the GitHub CLI (gh), then run gh auth login");
});

test("a refresh keeps the members of the teams it read, and reads them from there next time", async () => {
  const both = githubNode({ reviewRequests: { nodes: [askedTeam("Backend"), askedPerson("john")] } });
  const read = { at: NOW, members: { "example/backend": ["john"] } };
  setShared(StoreKey.TEAMS, { "example/backend": { members: ["jane"], at: NOW } });
  stub.exec = sites({ github: [both], gitlab: [], more: { "gh api graphql -f query={ t": json(teamMembers("john")) } });
  await refresh(true);
  assert.deepEqual(shared(StoreKey.TEAMS), read, "a cache stored in another shape is read again");
  stub.exec = sites({ github: [both], gitlab: [] });
  await refresh(true);
  assert.deepEqual([shared(StoreKey.TEAMS), data()?.pulls[0].requested], [read, ["john"]], "from the cache");
  stub.exec = sites({ github: failed("HTTP 502"), gitlab: [] });
  await refresh(true);
  assert.deepEqual(shared(StoreKey.TEAMS), read, "a failed search keeps the cache");
});

test("a refresh learns how long the running workflows take", async () => {
  const running = githubNode({ commits: { nodes: [{ commit: { statusCheckRollup: { state: "PENDING", contexts: {
    nodes: [{ __typename: "CheckRun", name: "unit", status: "IN_PROGRESS", startedAt: "2026-12-11T11:58:00Z",
      checkSuite: { workflowRun: { databaseId: 9, workflow: { databaseId: 7 } } } }] } } } }] } });
  stub.exec = sites({ github: [running], gitlab: failed("off"), more: { "gh api repos/": json({ workflow_runs: [
    { run_started_at: "2026-12-11T09:00:00Z", updated_at: "2026-12-11T09:06:00Z" }] }) } });
  await refresh();
  assert.deepEqual(durations(), { 7: 6 * 60_000 });
});

test("the button glows when a pull request turns ready, never for those ready at the first read", async () => {
  const waiting = githubNode({ reviewDecision: "REVIEW_REQUIRED", latestOpinionatedReviews: { nodes: [] } });
  stub.exec = sites({ github: [githubNode()], gitlab: [] });
  await refresh(true);
  assert.deepEqual([shared(StoreKey.READY), glowUntil()], [[PULL_URL], 0]);
  stub.exec = sites({ github: [waiting], gitlab: [] });
  await refresh(true);
  assert.deepEqual([shared(StoreKey.READY), glowUntil()], [[], 0]);
  stub.exec = sites({ github: [githubNode()], gitlab: [] });
  await refresh(true);
  assert.equal(glowUntil(), NOW + DEFAULTS.readyGlowSeconds * SECOND);
});

test("a glow of 0 seconds turns the glow off", async () => {
  stub.layout = () => layoutWith({ ready_glow_seconds: 0 });
  setShared(StoreKey.READY, []);
  stub.exec = sites({ gitlab: [] });
  await refresh(true);
  assert.equal(glowUntil(), 0);
});

test("a refresh that breaks still marks the end of its read", async () => {
  stub.layout = () => { throw new Error("no layout"); };
  await assert.rejects(refresh(true), { message: "no layout" });
  assert.equal(isFetching(), false);
});
