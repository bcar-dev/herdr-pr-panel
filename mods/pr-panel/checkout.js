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

/** Which line of a failed command's output says why it failed */
const Line = Object.freeze({ FIRST: "first", LAST: "last" });
/** Why a checkout failed, when the command printed nothing */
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
 * The first line a failed command printed, else a fallback
 * @param {{ stderr: string, stdout?: string }} result
 * @param {string} fallback
 * @param {string} [which] one of Line, the line where the command prints its reason
 */
function failure(result, fallback, which = Line.FIRST) {
  const lines = (result.stderr || result.stdout || "").trim().split("\n");
  return new Error((which === Line.FIRST ? lines[0] : lines.pop()) || fallback);
}

/**
 * The folder where Herdr makes worktrees, from worktrees.directory in settings.json, else ~/.herdr/worktrees. An
 * unreadable settings file leaves the default
 */
async function worktreesFolder() {
  let directory = DEFAULT_WORKTREES;
  try {
    const settings = JSON.parse((await readTextFile(`${appHome()}/${SETTINGS_FILE}`)) ?? "{}");
    if (typeof settings.worktrees?.directory === "string") directory = settings.worktrees.directory;
  } catch {
    directory = DEFAULT_WORKTREES;
  }
  return expandHome(directory).replace(TRAILING_SLASHES, "");
}

/**
 * Runs a command, answering null when it cannot start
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
 * Runs git, answering null when it cannot start
 * @param {string} folder
 * @param {string[]} args
 */
export function tryGit(folder, args) {
  return attempt("git", ["-C", folder, ...args], GH_TIMEOUT_MS);
}

/**
 * Runs git and answers its output when it succeeds, else null
 * @param {string} folder
 * @param {string[]} args
 */
async function gitOutput(folder, args) {
  const result = await tryGit(folder, args);
  return result?.code === 0 ? result.stdout.trim() : null;
}

/**
 * The sub-folders of a folder, none when it cannot be listed
 * @param {string} parent
 */
async function subFolders(parent) {
  const path = expandHome(parent);
  const listed = await attempt("ls", ["-1", path], GH_TIMEOUT_MS);
  return listed?.code === 0 ? listed.stdout.split("\n").filter(Boolean).map((name) => `${path}/${name}`) : [];
}

/**
 * The folders to search for a clone of the repository. They are every terminal's folder, every space's folder on this
 * computer, and the sub-folders of the folders the settings' `repos` names
 * @param {string[]} parents
 */
async function candidateFolders(parents) {
  /** @type {Set<string>} */
  const folders = new Set();
  for (const pane of panes()) if (pane.cwd) folders.add(pane.cwd);
  for (const space of spaces()) if (space.folder && !space.machine) folders.add(space.folder);
  for (const parent of parents) for (const folder of await subFolders(parent)) folders.add(folder);
  return [...folders];
}

/**
 * The repositories the folders are in, by their top folder
 * @param {string[]} folders
 */
async function repositoryRoots(folders) {
  const roots = new Set();
  for (const folder of folders) {
    const top = await gitOutput(folder, ["rev-parse", "--show-toplevel"]);
    if (top) roots.add(top);
  }
  return [...roots];
}

/**
 * A checked-out submodule of the repository whose remote is the one wanted, else null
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
 * Finds a clone of the repository on this computer. A clone is a folder whose git remote `origin` is the repository,
 * or a submodule with that remote in one of those folders' repositories. Null when there is none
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
 * Clones the repository on the pull request's branch, through gh or glab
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
 * A clone's checkout of the pull request's branch. It is the worktree the clone already has, else a new one at the path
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
