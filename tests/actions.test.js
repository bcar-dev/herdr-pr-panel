import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { GH_TIMEOUT_MS } from "../mods/pr-panel/config.js";
import { changeReviewer, fixConflicts, fixPipeline, merge, openPage, rebase } from "../mods/pr-panel/actions.js";
import { DEFAULT_FIX_PROMPT } from "../mods/pr-panel/lib/agent.js";
import { Tone, Work } from "../mods/pr-panel/lib/model.js";
import { data, work } from "../mods/pr-panel/store.js";
import {
  HEAD_SHA, MERGE_SHA, PULL_URL, check, githubPull, gitlabPull, mergeRequestNode,
} from "./fixtures/pulls.js";
import { failed, json, ok, shell } from "./fixtures/shell.js";
import { layoutWith } from "./fixtures/store.js";

const FOLDER = "/home/joe/.herdr/worktrees/storefront/feature-retry";
const MERGE_FOLDER = "/home/joe/.herdr/worktrees/catalog/back-7046";
const CLAUDE = Object.freeze({ key: "claude", installed: true, run: ["claude"] });
const CODEX = Object.freeze({ key: "codex", installed: false, run: ["codex", "--full-auto"] });

beforeEach(reset);

/** Lets the work the action left running end, such as the notice of a page that did not open */
const settled = () => new Promise((resolve) => setImmediate(resolve));
/**
 * Answers a program with a result, and keeps the work under way on each pull request while it runs
 * @param {unknown} result
 * @param {unknown[]} seen
 */
const noting = (result, seen) => () => {
  seen.push(work());
  return result;
};

test("a page opens in the browser, with open on macOS", async () => {
  stub.exec = shell({ open: ok() });
  openPage(PULL_URL);
  await settled();
  assert.deepEqual(recorded.executed.map(([command, args]) => [command, ...args]), [["open", PULL_URL]]);
  assert.deepEqual(recorded.notified, []);
});

test("a page opens with xdg-open on Linux, and with open when Herdr has no window", async () => {
  stub.window = () => ({ platform: "linux", visible: true });
  openPage(PULL_URL);
  stub.window = () => null;
  openPage(PULL_URL);
  assert.deepEqual(recorded.executed.map(([command]) => command), ["xdg-open", "open"]);
});

test("only a web page opens, never a file or an app", () => {
  for (const url of ["file:///etc/passwd", "javascript:alert(1)", "http://example.com", "/code/storefront"]) {
    openPage(url);
  }
  assert.equal(recorded.executed.length, 0);
});

test("a page that does not open says so", async () => {
  stub.exec = shell({ open: new Error("ENOENT") });
  openPage(PULL_URL);
  await settled();
  assert.deepEqual(recorded.notified, [{ title: `Could not open ${PULL_URL}`, level: "error" }]);
});

test("a GitHub rebase updates the branch with rebase, shows the work, says it is done, then reads again", async () => {
  const seen = [];
  stub.exec = shell({ "gh pr update-branch": noting(ok(), seen) });
  await rebase(githubPull());
  assert.deepEqual(recorded.executed[0], ["gh", ["pr", "update-branch", PULL_URL, "--rebase"],
    { timeout: GH_TIMEOUT_MS * 2 }]);
  assert.deepEqual(seen, [{ [PULL_URL]: Work.REBASING }]);
  assert.deepEqual(work(), {});
  assert.deepEqual(recorded.notified, [{ title: "Rebased storefront#118 on dev", level: "success", timeout: 3000 }]);
  assert.ok(data(), "the list is read again");
});

test("a GitLab rebase asks GitLab to rebase, which it does in the background", async () => {
  stub.exec = shell({ "glab mr rebase": ok() });
  await rebase(gitlabPull());
  assert.deepEqual(recorded.executed[0][1], ["mr", "rebase", "491", "-R", "https://gitlab.com/example/catalog"]);
  assert.equal(recorded.notified[0].title, "GitLab is rebasing catalog!491 on dev");
});

test("a rebase that fails says why, from the first line the tool printed or its exit code", async () => {
  stub.exec = shell({ "gh pr update-branch": failed("! the merge commit cannot be cleanly created\nsee the page") });
  await rebase(githubPull());
  stub.exec = shell({ "gh pr update-branch": failed("", 2) });
  await rebase(githubPull());
  assert.deepEqual(recorded.notified, [
    { title: "Could not rebase storefront#118", body: "! the merge commit cannot be cleanly created", level: "error" },
    { title: "Could not rebase storefront#118", body: "gh ended with code 2", level: "error" },
  ]);
  assert.deepEqual(work(), {});
});

test("a rebase that throws something other than an error says it as text", async () => {
  stub.exec = async () => { throw "gh is busy"; };
  await rebase(githubPull());
  assert.equal(recorded.notified[0].body, "gh is busy");
});

test("a GitHub merge takes the user's merge method and the head commit read, shows the work, then reads again",
  async () => {
    const seen = [];
    stub.exec = shell({ "gh pr merge": noting(ok("✓ Squashed and merged pull request #118"), seen) });
    await merge(githubPull());
    assert.deepEqual(recorded.executed[0], ["gh", ["pr", "merge", PULL_URL, "--squash", "--match-head-commit",
      HEAD_SHA], { timeout: GH_TIMEOUT_MS * 2 }]);
    assert.deepEqual(seen, [{ [PULL_URL]: Work.MERGING }]);
    assert.deepEqual(work(), {});
    assert.deepEqual(recorded.notified, [{ title: "Merged storefront#118 into dev", level: "success", timeout: 3000 }]);
    assert.ok(data(), "the list is read again");
  });

test("each GitHub merge method has its flag, and a merge method GitHub did not give merges with a merge commit",
  async () => {
    stub.exec = shell({ "gh pr merge": ok() });
    for (const mergeMethod of ["MERGE", "SQUASH", "REBASE", null, "FAST_FORWARD"]) {
      await merge(githubPull({}, { mergeMethod }));
    }
    const flags = recorded.executed.filter(([tool, args]) => tool === "gh" && args[1] === "merge")
      .map(([, args]) => args[3]);
    assert.deepEqual(flags, ["--merge", "--squash", "--rebase", "--merge", "--merge"]);
  });

test("a GitLab merge asks GitLab's merge API on the project's host, for the head commit read", async () => {
  stub.exec = shell({ "glab api": ok("{}") });
  await merge(gitlabPull({ webUrl: "https://gitlab.example.com/example/tools/catalog/-/merge_requests/491",
    project: { fullPath: "example/tools/catalog", path: "catalog" } }));
  assert.deepEqual(recorded.executed[0][1], ["api", "--method", "PUT", "--hostname", "gitlab.example.com",
    "projects/example%2Ftools%2Fcatalog/merge_requests/491/merge", "-f", `sha=${MERGE_SHA}`]);
  assert.equal(recorded.notified[0].title, "Merged catalog!491 into dev");
});

test("a base behind a merge queue takes the pull request in its queue, and the notice says so", async () => {
  stub.exec = shell({ "gh pr merge": ok("", "✓ Pull request #118 will be added to the merge queue for dev") });
  await merge(githubPull());
  assert.equal(recorded.notified[0].title, "Added storefront#118 to the merge queue of dev");
});

test("a merge that fails says why, leaves no work shown, and reads again to show what blocks it", async () => {
  stub.exec = shell({ "gh pr merge": failed("X Pull request was not merged: Head branch was modified\nmore") });
  await merge(githubPull());
  assert.deepEqual(recorded.notified, [{ title: "Could not merge storefront#118",
    body: "X Pull request was not merged: Head branch was modified", level: "error" }]);
  assert.deepEqual(work(), {});
  assert.ok(data(), "the list is read again");
});

test("a GitHub reviewer is asked or taken off by login or team, with the work shown, then the list read again",
  async () => {
    const seen = [];
    stub.exec = shell({ "gh pr edit": noting(ok(), seen) });
    assert.equal(await changeReviewer(githubPull(), { name: "Jane Doe", id: "jane" }, true), true);
    await changeReviewer(githubPull(), { name: "Backend", id: "example/backend" }, false);
    const edits = recorded.executed.filter(([, args]) => args[1] === "edit").map(([, args]) => args);
    assert.deepEqual(edits, [["pr", "edit", PULL_URL, "--add-reviewer", "jane"],
      ["pr", "edit", PULL_URL, "--remove-reviewer", "example/backend"]]);
    assert.deepEqual(seen, [{ [PULL_URL]: Work.REVIEWERS }, { [PULL_URL]: Work.REVIEWERS }]);
    assert.deepEqual(work(), {});
    assert.deepEqual(recorded.notified.map((notice) => notice.title), ["Asked Jane Doe to review storefront#118",
      "Took Backend off the reviewers of storefront#118"]);
    assert.ok(data(), "the list is read again");
  });

test("a GitLab reviewer is added or removed by username with glab, on the project", async () => {
  stub.exec = shell({ "glab mr update": ok() });
  await changeReviewer(gitlabPull(), { name: "Erika M", id: "erika" }, true);
  await changeReviewer(gitlabPull(), { name: "Erika M", id: "erika" }, false);
  const edits = recorded.executed.filter(([, args]) => args[1] === "update").map(([, args]) => args);
  assert.deepEqual(edits, [["mr", "update", "491", "-R", "https://gitlab.com/example/catalog", "--reviewer", "+erika"],
    ["mr", "update", "491", "-R", "https://gitlab.com/example/catalog", "--reviewer", "-erika"]]);
});

test("a reviewer change that fails says why, and leaves no work shown", async () => {
  stub.exec = shell({ "gh pr edit": failed("could not request reviewer: 'zoe' not found\nmore") });
  assert.equal(await changeReviewer(githubPull(), { name: "zoe", id: "zoe" }, true), false);
  assert.deepEqual(recorded.notified, [{ title: "Could not change the reviewers of storefront#118",
    body: "could not request reviewer: 'zoe' not found", level: "error" }]);
  assert.deepEqual(work(), {});
});

test("a conflict starts the agent the settings name, in a new space on the branch, told to resolve it", async () => {
  const seen = [];
  stub.layout = () => layoutWith({ agent: ["claude", "--model", "opus"] });
  stub.exec = shell({ "gh repo clone": noting(ok(), seen) });
  await fixConflicts(githubPull());
  assert.deepEqual(seen, [{ [PULL_URL]: Work.CONFLICT_AGENT }]);
  assert.deepEqual(recorded.ran, [["space.new", { name: "storefront#118", folder: FOLDER, tab: "conflicts",
    argv: ["claude", "--model", "opus"], task: DEFAULT_FIX_PROMPT.replace("{url}", PULL_URL) }]]);
  assert.deepEqual(work(), {});
});

test("the agent is the one whose key the settings name, else the first installed one Herdr knows", async () => {
  stub.exec = shell({ "gh repo clone": ok() });
  stub.knownAgents = async () => [CODEX, CLAUDE];
  stub.layout = () => layoutWith({ agent: "codex" });
  await fixConflicts(githubPull());
  stub.layout = () => layoutWith({ agent: "unknown" });
  await fixConflicts(githubPull());
  stub.layout = () => layoutWith({});
  await fixConflicts(githubPull());
  assert.deepEqual(recorded.ran.map(([, space]) => space.argv), [CODEX.run, CLAUDE.run, CLAUDE.run]);
});

test("with no agent installed, or none Herdr can list, nothing starts and the panel says how to name one", async () => {
  stub.knownAgents = async () => [CODEX];
  await fixConflicts(githubPull());
  stub.knownAgents = async () => { throw new Error("no agents file"); };
  await fixConflicts(githubPull());
  const notice = { title: "Could not start an agent on storefront#118",
    body: "No agent installed: name one in the panel's settings (agent)", level: "error" };
  assert.deepEqual(recorded.notified, [notice, notice]);
  assert.deepEqual([recorded.ran, recorded.executed, work()], [[], [], {}]);
});

test("a branch that cannot be checked out starts no agent, and says why", async () => {
  stub.knownAgents = async () => [CLAUDE];
  await fixConflicts(githubPull({ headRepository: { nameWithOwner: "someone/storefront" } }));
  assert.deepEqual(recorded.notified, [{ title: "Could not start an agent on storefront#118",
    body: "Its branch is on a fork: check it out by hand", level: "error" }]);
  assert.deepEqual(recorded.ran, []);
});

test("failed checks start an agent told the failed jobs, on a checkout moved to the branch's last commit", async () => {
  const seen = [];
  stub.knownAgents = async () => [CLAUDE];
  stub.exec = shell({ "gh repo clone": noting(ok(), seen),
    [`git -C ${FOLDER} merge --ff-only origin/feature-retry`]: ok() });
  const pull = githubPull({}, { checks: [check({ tone: Tone.FAILED })] });
  await fixPipeline(pull);
  assert.deepEqual(seen, [{ [PULL_URL]: Work.PIPELINE_AGENT }]);
  assert.equal(recorded.executed.at(-1)?.[1].join(" "), `-C ${FOLDER} merge --ff-only origin/feature-retry`);
  const [[command, space]] = recorded.ran;
  assert.deepEqual([command, space.tab, space.folder], ["space.new", "pipeline", FOLDER]);
  const run = "https://github.com/example/storefront/actions/runs/9";
  assert.equal(space.task, `Job ${run}/job/31 on pipeline ${run} is failing,`
    + ` investigate and fix on branch feature-retry. Commit and push the fix: it adds to ${PULL_URL}`);
});

test("a failed GitLab pipeline starts an agent told the jobs GitLab names", async () => {
  stub.knownAgents = async () => [CLAUDE];
  stub.exec = shell({
    "glab repo clone": ok(),
    "glab api graphql -f query={ project": json({ data: { project: { pipeline: { jobs: { nodes: [
      { name: "rspec", webPath: "/example/catalog/-/jobs/31", allowFailure: false }] } } } } }),
    git: ok(),
  });
  await fixPipeline(gitlabPull({ headPipeline: { ...mergeRequestNode().headPipeline, status: "FAILED" } }));
  const [[, space]] = recorded.ran;
  assert.equal(space.folder, MERGE_FOLDER);
  assert.ok(space.task.startsWith("Job https://gitlab.com/example/catalog/-/jobs/31 on pipeline https://gitlab.com/"));
});
