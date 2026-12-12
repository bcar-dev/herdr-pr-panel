import { fill } from "./format.js";

/** The first message of the agent a conflict's click starts, on the pull request's branch */
export const DEFAULT_FIX_PROMPT = "{url} -> Rebase on the base branch, resolve the conflicts and commit."
  + " When done ask me to push.";

/** The first message of the agent a failed pipeline's click starts, on the pull request's branch */
export const DEFAULT_PIPELINE_PROMPT = "Job {job} on pipeline {pipeline} is failing, investigate and fix on branch"
  + " {branch}. Commit and push the fix: it adds to {url}";

/** The folder name of a branch whose name leaves nothing usable, since a folder name is never empty, "." or ".." */
const FALLBACK_FOLDER = "branch";
const WORKTREE_LINE = "worktree ";
const BRANCH_LINE = "branch ";
const HEADS = /^refs\/heads\//;

/**
 * The agent's first message for a conflict
 * @param {string} template with {url}, {base}, {head}, {number} and {repo}
 * @param {Pull} pull
 */
export function fixPrompt(template, pull) {
  return fill(template, { url: pull.url, base: pull.base, head: pull.head, number: String(pull.number),
    repo: pull.nameWithOwner });
}

/**
 * The agent's first message for a failed pipeline
 * @param {string} template with {job}, {pipeline}, {branch}, {url}, {base}, {number} and {repo}
 * @param {Pull} pull
 * @param {FailedJobs} failed
 */
export function pipelinePrompt(template, pull, failed) {
  return fill(template, { job: failed.jobs.join(", "), pipeline: failed.pipelines.join(", "), branch: pull.head,
    url: pull.url, base: pull.base, number: String(pull.number), repo: pull.nameWithOwner });
}

/**
 * The folder name of a branch's checkout, as Herdr names a worktree's folder
 * @param {string} branch
 */
export function slug(branch) {
  const name = branch.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-").replace(/^-+|-+$/g, "");
  return name === "" || name === "." || name === ".." ? FALLBACK_FOLDER : name;
}

/**
 * Reads `git worktree list --porcelain` as { path, branch } entries, the main checkout first
 * @param {string} porcelain
 * @return {{ path: string, branch: string | null }[]}
 */
export function worktrees(porcelain) {
  return porcelain.split(/\n\n+/).flatMap((block) => {
    const lines = block.split("\n");
    const path = lines.find((line) => line.startsWith(WORKTREE_LINE))?.slice(WORKTREE_LINE.length);
    const branch = lines.find((line) => line.startsWith(BRANCH_LINE))?.slice(BRANCH_LINE.length).replace(HEADS, "")
      ?? null;
    return path ? [{ path, branch }] : [];
  });
}
