import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { CLONE_TIMEOUT_MS, GH_TIMEOUT_MS } from "../mods/pr-panel/config.js";
import { checkoutOf, git, tryGit } from "../mods/pr-panel/checkout.js";
import { githubPull, gitlabPull } from "./fixtures/pulls.js";
import { failed, ok, shell } from "./fixtures/shell.js";

const WORKTREES = "/home/joe/.herdr/worktrees";
const NEW_PATH = `${WORKTREES}/storefront/feature-retry`;
const CLONE = "/code/storefront";
const ORIGIN = "git@github.com:example/storefront.git";
/** What git lists for a clone with only its main checkout */
const MAIN_ONLY = `worktree ${CLONE}\nHEAD 1a2b\nbranch refs/heads/dev\n`;

beforeEach(reset);

/** @param {string[]} lines */
const lines = (...lines) => lines.join("\n");
/**
 * The answers of a clone in a folder: its top folder, its origin, and what its worktrees are
 * @param {string} folder
 * @param {Record<string, unknown>} [answers]
 */
const clone = (folder, answers = {}) => ({
  [`git -C ${folder} rev-parse --show-toplevel`]: ok(`${folder}\n`),
  [`git -C ${folder} remote get-url origin`]: ok(`${ORIGIN}\n`),
  [`git -C ${folder} fetch origin refs/heads/feature-retry refs/heads/dev`]: ok(),
  [`git -C ${folder} worktree prune`]: ok(),
  [`git -C ${folder} worktree list --porcelain`]: ok(MAIN_ONLY),
  [`git -C ${folder} show-ref --verify --quiet refs/heads/feature-retry`]: failed(),
  [`git -C ${folder} worktree add`]: ok(),
  ...answers,
});
/** The command lines run, without their options */
const ran = () => recorded.executed.map(([command, args]) => [command, ...args].join(" "));

test("a branch on a fork, or with a name git would read as an option, is not checked out", async () => {
  await assert.rejects(checkoutOf(githubPull({ headRepository: { nameWithOwner: "someone/storefront" } }), []),
    { message: "Its branch is on a fork: check it out by hand" });
  await assert.rejects(checkoutOf(githubPull({ headRefName: "-x" }), []),
    { message: "\"-x\" is not a branch name git accepts" });
  assert.equal(recorded.executed.length, 0);
});

test("a clone in a terminal's folder is found, and its worktree of the branch used as it is", async () => {
  stub.panes = () => [{ cwd: `${CLONE}/src` }, {}];
  stub.exec = shell({
    ...clone(CLONE, { [`git -C ${CLONE} worktree list --porcelain`]: ok(lines(MAIN_ONLY,
      `worktree ${CLONE}-retry`, "HEAD 3c4d", "branch refs/heads/feature-retry")) }),
    [`git -C ${CLONE}/src rev-parse --show-toplevel`]: ok(CLONE),
  });
  assert.equal(await checkoutOf(githubPull(), []), `${CLONE}-retry`);
  assert.deepEqual(ran(), [`git -C ${CLONE}/src rev-parse --show-toplevel`, `git -C ${CLONE} remote get-url origin`,
    `git -C ${CLONE} fetch origin refs/heads/feature-retry refs/heads/dev`, `git -C ${CLONE} worktree prune`,
    `git -C ${CLONE} worktree list --porcelain`]);
  assert.equal(recorded.executed[2][2].timeout, CLONE_TIMEOUT_MS, "a fetch may take as long as a clone");
});

test("a clone without the branch checked out gets a worktree on its local branch", async () => {
  stub.spaces = () => [{ folder: CLONE }];
  stub.exec = shell(clone(CLONE, { [`git -C ${CLONE} show-ref --verify --quiet refs/heads/feature-retry`]: ok() }));
  assert.equal(await checkoutOf(githubPull(), []), NEW_PATH);
  assert.equal(ran().at(-1), `git -C ${CLONE} worktree add ${NEW_PATH} feature-retry`);
});

test("a clone without the local branch gets a worktree that tracks the remote branch", async () => {
  stub.spaces = () => [{ folder: CLONE }];
  stub.exec = shell(clone(CLONE));
  assert.equal(await checkoutOf(githubPull(), []), NEW_PATH);
  assert.equal(ran().at(-1), `git -C ${CLONE} worktree add --track -b feature-retry ${NEW_PATH} origin/feature-retry`);
});

test("a fetch that fails says the first line git printed, or that the fetch failed", async () => {
  stub.spaces = () => [{ folder: CLONE }];
  const fetch = `git -C ${CLONE} fetch origin refs/heads/feature-retry refs/heads/dev`;
  stub.exec = shell(clone(CLONE, { [fetch]: failed("fatal: couldn't find remote ref feature-retry\nfatal: the end") }));
  await assert.rejects(checkoutOf(githubPull(), []), { message: "fatal: couldn't find remote ref feature-retry" });
  stub.exec = shell(clone(CLONE, { [fetch]: failed() }));
  await assert.rejects(checkoutOf(githubPull(), []), { message: "git fetch failed" });
});

test("a worktree git cannot add says the last line git printed, or that the add failed", async () => {
  stub.spaces = () => [{ folder: CLONE }];
  const add = `git -C ${CLONE} worktree add`;
  stub.exec = shell(clone(CLONE, { [add]: failed("Preparing worktree\nfatal: 'feature-retry' is already used\n") }));
  await assert.rejects(checkoutOf(githubPull(), []), { message: "fatal: 'feature-retry' is already used" });
  stub.exec = shell(clone(CLONE, { [add]: failed("", 128, "") }));
  await assert.rejects(checkoutOf(githubPull(), []), { message: "git worktree add failed" });
});

test("the clones are searched in the sub-folders of the settings' repos too, each repository once", async () => {
  stub.panes = () => [{ cwd: "/home/joe/code/storefront" }];
  stub.spaces = () => [{ folder: "/remote/storefront", machine: "build-box" }, {}];
  stub.exec = shell({
    "ls -1 /home/joe/code": ok("notes\nstorefront\n"),
    "ls -1 /srv/missing": failed("No such file or directory"),
    "git -C /home/joe/code/notes rev-parse --show-toplevel": failed("fatal: not a git repository"),
    ...clone("/home/joe/code/storefront", { "git -C /home/joe/code/storefront worktree list --porcelain":
      ok("worktree /home/joe/code/storefront\nHEAD 1a2b\nbranch refs/heads/feature-retry\n") }),
  });
  assert.equal(await checkoutOf(githubPull(), ["~/code", "/srv/missing"]), "/home/joe/code/storefront");
  assert.equal(ran().filter((line) => line.includes("remote get-url")).length, 1);
  assert.ok(ran().every((line) => !line.includes("/remote/")), "a space on another computer is not searched");
});

test("a folder that cannot be listed, or a git that cannot start, finds no clone", async () => {
  stub.panes = () => [{ cwd: CLONE }];
  stub.exec = shell({ ls: new Error("ENOENT"), git: new Error("ENOENT"), "gh repo clone": ok() });
  assert.equal(await checkoutOf(githubPull(), ["~/code"]), NEW_PATH);
});

test("a clone whose origin is another repository is not used", async () => {
  stub.spaces = () => [{ folder: "/code/notes" }];
  stub.exec = shell({
    ...clone("/code/notes", { "git -C /code/notes remote get-url origin": ok("git@github.com:example/notes.git") }),
    "git -C /code/notes config": failed(),
    "gh repo clone": ok(),
  });
  assert.equal(await checkoutOf(githubPull(), []), NEW_PATH);
});

test("a submodule with the repository as its remote is found in another repository's clone", async () => {
  const platform = "/code/platform";
  const submodule = `${platform}/apps/storefront`;
  stub.spaces = () => [{ folder: platform }];
  stub.exec = shell({
    [`git -C ${platform} rev-parse --show-toplevel`]: ok(platform),
    [`git -C ${platform} remote get-url origin`]: ok("git@github.com:example/platform.git"),
    [`git -C ${platform} config --file .gitmodules --get-regexp url`]: ok(lines(
      "submodule.web.url git@github.com:example/web.git", "broken", `submodule.storefront.url ${ORIGIN}`)),
    [`git -C ${platform} config --file .gitmodules submodule.storefront.path`]: ok("apps/storefront\n"),
    ...clone(submodule, { [`git -C ${submodule} worktree list --porcelain`]:
      ok(`worktree ${submodule}\nHEAD 1a2b\nbranch refs/heads/feature-retry\n`) }),
  });
  assert.equal(await checkoutOf(githubPull(), []), submodule);
});

test("a submodule with no path, or not checked out, is not used", async () => {
  const platform = "/code/platform";
  stub.spaces = () => [{ folder: platform }];
  const answers = {
    [`git -C ${platform} rev-parse --show-toplevel`]: ok(platform),
    [`git -C ${platform} remote get-url origin`]: ok("git@github.com:example/platform.git"),
    [`git -C ${platform} config --file .gitmodules --get-regexp url`]: ok(`submodule.storefront.url ${ORIGIN}`),
    "gh repo clone": ok(),
  };
  const submodulePath = `git -C ${platform} config --file .gitmodules submodule.storefront.path`;
  stub.exec = shell({ ...answers, [submodulePath]: failed() });
  assert.equal(await checkoutOf(githubPull(), []), NEW_PATH);
  stub.exec = shell({ ...answers,
    [`git -C ${platform} config --file .gitmodules submodule.storefront.path`]: ok("apps/storefront"),
    [`git -C ${platform}/apps/storefront rev-parse --show-toplevel`]: ok(platform) });
  assert.equal(await checkoutOf(githubPull(), []), NEW_PATH);
});

test("with no clone, the branch is cloned fresh under Herdr's worktrees folder through gh", async () => {
  stub.exec = shell({ "gh repo clone": ok() });
  assert.equal(await checkoutOf(githubPull(), []), NEW_PATH);
  assert.deepEqual(recorded.executed, [["gh", ["repo", "clone", "example/storefront", NEW_PATH, "--", "--branch",
    "feature-retry"], { timeout: CLONE_TIMEOUT_MS }]]);
});

test("a merge request is cloned through glab, by its project's page on a self-managed GitLab", async () => {
  stub.exec = shell({ "glab repo clone": ok() });
  const path = `${WORKTREES}/catalog/back-7046`;
  assert.equal(await checkoutOf(gitlabPull(), []), path);
  await checkoutOf(gitlabPull({ webUrl: "https://gitlab.example.com/example/catalog/-/merge_requests/12" }), []);
  assert.deepEqual(ran(), [`glab repo clone example/catalog ${path} -- --branch back-7046`,
    `glab repo clone https://gitlab.example.com/example/catalog ${path} -- --branch back-7046`]);
});

test("a clone that fails says the last line the tool printed, or that the clone failed", async () => {
  stub.exec = shell({ "glab repo clone": failed("Cloning into 'catalog'...\nERROR: Project not found\n") });
  await assert.rejects(checkoutOf(gitlabPull(), []), { message: "ERROR: Project not found" });
  stub.exec = shell({ "glab repo clone": failed() });
  await assert.rejects(checkoutOf(gitlabPull(), []), { message: "glab repo clone failed" });
});

test("the worktrees folder comes from Herdr's settings, with ~ for the home folder and no trailing slash", async () => {
  stub.exec = shell({ "gh repo clone": ok() });
  /** @param {unknown} answer what settings.json holds, or an Error when it cannot be read */
  const folderWith = async (answer) => {
    stub.readTextFile = async (path) => {
      assert.equal(path, "/herdr/settings.json");
      if (answer instanceof Error) throw answer;
      return /** @type {string | null} */ (answer);
    };
    return checkoutOf(githubPull(), []);
  };
  assert.equal(await folderWith(JSON.stringify({ worktrees: { directory: "~/trees/" } })),
    "/home/joe/trees/storefront/feature-retry");
  assert.equal(await folderWith(JSON.stringify({ worktrees: { directory: "/srv/trees//" } })),
    "/srv/trees/storefront/feature-retry");
  assert.equal(await folderWith(JSON.stringify({ worktrees: { directory: "~joe/trees" } })),
    "~joe/trees/storefront/feature-retry", "only a ~ alone stands for the home folder");
  for (const unusable of [JSON.stringify({ worktrees: { directory: 3 } }), "{ not json", null, new Error("EACCES")]) {
    assert.equal(await folderWith(unusable), NEW_PATH, String(unusable));
  }
});

test("git runs in a folder, and tryGit answers null when git cannot start", async () => {
  stub.exec = shell({ "git -C /code status": ok("clean") });
  assert.deepEqual(await git("/code", ["status"]), ok("clean"));
  assert.deepEqual(await tryGit("/code", ["status"]), ok("clean"));
  assert.equal(recorded.executed[0][2].timeout, GH_TIMEOUT_MS);
  stub.exec = shell({ git: new Error("ENOENT") });
  assert.equal(await tryGit("/code", ["status"]), null);
  await assert.rejects(git("/code", ["status"]), { message: "ENOENT" });
});
