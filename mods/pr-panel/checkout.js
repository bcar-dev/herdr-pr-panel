import { appHome, exec, home, panes, readTextFile, spaces } from "herdr";
import { CLONE_TIMEOUT_MS, GH_TIMEOUT_MS } from "./config.js";
import { slug, worktrees } from "./lib/agent.js";
import { fill } from "./lib/format.js";
import { hostOf, projectUrl, remotePath } from "./lib/links.js";
import { Site, siteOf } from "./lib/model.js";
import { Tool } from "./cli.js";

const DEFAULT_WORKTREES = "~/.herdr/worktrees";
const SETTINGS_FILE = "settings.json";
const GITLAB_COM = "gitlab.com";
const HOME = /^~(?=\/|$)/;
const TRAILING_SLASHES = /\/+$/;
const SUBMODULE_KEY = /^submodule\.|\.url$/g;
const GIT_MODULES = ".gitmodules";

const Line = Object.freeze({ FIRST: "first", LAST: "last" });
const Failure = Object.freeze({
  CLONE: "{tool} repo clone failed",
  FETCH: "git fetch failed",
  WORKTREE: "git worktree add failed",
  FORK: "Its branch is on a fork: check it out by hand",
  BAD_BRANCH: "\"{branch}\" is not a branch name git accepts",
});
/** @param {string} path */
function expandHome(path) {
  return path.replace(HOME, home());
}

/**
 * @param {{ stderr: string, stdout?: string }} result
 * @param {string} fallback
 * @param {string} [which] one of Line, the line where the command prints its reason
 */
function failure(result, fallback, which = Line.FIRST) {
  const lines = (result.stderr || result.stdout || "").trim().split("\n");
  return new Error((which === Line.FIRST ? lines[0] : lines.pop()) || fallback);
}

async function worktreesFolder() {
  let directory = DEFAULT_WORKTREES;
  try {
    const settings = JSON.parse((await readTextFile(`${appHome()}/${SETTINGS_FILE}`)) ?? "{}");
    if (typeof settings.worktrees?.directory === "string") directory = settings.worktrees.directory;
  } catch {}
  return expandHome(directory).replace(TRAILING_SLASHES, "");
}

/**
 * @param {string} command
 * @param {string[]} args
 * @param {number} timeout
 * @return {Promise<ExecResult | null>}
 */
async function attempt(command, args, timeout) {
  try {
    return await exec(command, args, { timeout });
  } catch {
    return null;
  }
}

/**
 * @param {string} folder
 * @param {string[]} args
 * @param {number} [timeout]
 */
export function git(folder, args, timeout = GH_TIMEOUT_MS) {
  return exec("git", ["-C", folder, ...args], { timeout });
}

/**
 * Null when git cannot start
 * @param {string} folder
 * @param {string[]} args
 */
export function tryGit(folder, args) {
  return attempt("git", ["-C", folder, ...args], GH_TIMEOUT_MS);
}

/**
 * @param {string} folder
 * @param {string[]} args
 */
async function gitOutput(folder, args) {
  const result = await tryGit(folder, args);
  return result?.code === 0 ? result.stdout.trim() : null;
}

/** @param {string} parent */
async function subFolders(parent) {
  const path = expandHome(parent);
  const listed = await attempt("ls", ["-1", path], GH_TIMEOUT_MS);
  return listed?.code === 0 ? listed.stdout.split("\n").filter(Boolean).map((name) => `${path}/${name}`) : [];
}

/** @param {string[]} parents */
async function candidateFolders(parents) {
  /** @type {Set<string>} */
  const folders = new Set();
  for (const pane of panes()) if (pane.cwd) folders.add(pane.cwd);
  for (const space of spaces()) if (space.folder && !space.machine) folders.add(space.folder);
  for (const parent of parents) for (const folder of await subFolders(parent)) folders.add(folder);
  return [...folders];
}

/** @param {string[]} folders */
async function repositoryRoots(folders) {
  const roots = new Set();
  for (const folder of folders) {
    const top = await gitOutput(folder, ["rev-parse", "--show-toplevel"]);
    if (top) roots.add(top);
  }
  return [...roots];
}

/**
 * @param {string} root
 * @param {(url: string) => boolean} wanted
 */
async function submoduleOf(root, wanted) {
  const modules = await gitOutput(root, ["config", "--file", GIT_MODULES, "--get-regexp", "url"]);
  for (const line of modules ? modules.split("\n") : []) {
    const [key, url] = line.trim().split(/\s+/);
    if (!url || !wanted(url)) continue;
    const name = key.replace(SUBMODULE_KEY, "");
    const path = await gitOutput(root, ["config", "--file", GIT_MODULES, `submodule.${name}.path`]);
    const folder = path ? `${root}/${path}` : null;
    if (folder && (await gitOutput(folder, ["rev-parse", "--show-toplevel"])) === folder) return folder;
  }
  return null;
}

/**
 * @param {Pull} pull
 * @param {string[]} parents
 */
async function findClone(pull, parents) {
  const name = pull.nameWithOwner.toLowerCase();
  const host = hostOf(pull);
  const wanted = (/** @type {string} */ url) => remotePath(url, host) === name;
  const roots = await repositoryRoots(await candidateFolders(parents));
  for (const root of roots) {
    const origin = await gitOutput(root, ["remote", "get-url", "origin"]);
    if (origin && wanted(origin)) return root;
  }
  for (const root of roots) {
    const submodule = await submoduleOf(root, wanted);
    if (submodule) return submodule;
  }
  return null;
}

/**
 * @param {Pull} pull
 * @param {string} path
 */
async function cloneFresh(pull, path) {
  const gitlab = siteOf(pull) === Site.GITLAB;
  const tool = gitlab ? Tool.GLAB : Tool.GH;
  const repository = gitlab && hostOf(pull) !== GITLAB_COM ? projectUrl(pull) : pull.nameWithOwner;
  const cloned = await exec(tool, ["repo", "clone", repository, path, "--", "--branch", pull.head],
    { timeout: CLONE_TIMEOUT_MS });
  if (cloned.code !== 0) throw failure(cloned, fill(Failure.CLONE, { tool }), Line.LAST);
  return path;
}

/**
 * @param {Pull} pull
 * @param {string} clone
 * @param {string} path
 */
async function worktreeOf(pull, clone, path) {
  // Full names, since git reads a bare branch name that starts with "-" as an option
  const fetched = await git(clone, ["fetch", "origin", `refs/heads/${pull.head}`, `refs/heads/${pull.base}`],
    CLONE_TIMEOUT_MS);
  if (fetched.code !== 0) throw failure(fetched, Failure.FETCH);
  await git(clone, ["worktree", "prune"]);
  const listed = await git(clone, ["worktree", "list", "--porcelain"]);
  const existing = worktrees(listed.stdout).find((checkout) => checkout.branch === pull.head)?.path;
  if (existing) return existing;
  const local = (await git(clone, ["show-ref", "--verify", "--quiet", `refs/heads/${pull.head}`])).code === 0;
  const added = await git(clone, local ? ["worktree", "add", path, pull.head]
    : ["worktree", "add", "--track", "-b", pull.head, path, `origin/${pull.head}`], CLONE_TIMEOUT_MS);
  if (added.code !== 0) throw failure(added, Failure.WORKTREE, Line.LAST);
  return path;
}

/**
 * Returns a checkout of the pull request's branch. It is the checkout a clone already has, a new worktree of a clone,
 * or a fresh clone under Herdr's worktrees folder when this computer has no clone
 * @param {Pull} pull
 * @param {string[]} parents the settings' `repos`
 */
export async function checkoutOf(pull, parents) {
  if (pull.fork) throw new Error(Failure.FORK);
  if (pull.head.startsWith("-")) throw new Error(fill(Failure.BAD_BRANCH, { branch: pull.head }));
  const path = `${await worktreesFolder()}/${pull.repo}/${slug(pull.head)}`;
  const clone = await findClone(pull, parents);
  return clone ? worktreeOf(pull, clone, path) : cloneFresh(pull, path);
}
