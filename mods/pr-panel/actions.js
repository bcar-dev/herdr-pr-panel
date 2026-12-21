import { exec, knownAgents, notify, run, window } from "herdr";
import { GH_TIMEOUT_MS } from "./config.js";
import { Tool } from "./cli.js";
import { checkoutOf, tryGit } from "./checkout.js";
import { fixPrompt, pipelinePrompt } from "./lib/agent.js";
import { fill } from "./lib/format.js";
import { failedGithubJobs } from "./lib/github.js";
import { hostOf, projectUrl, reference, siteName } from "./lib/links.js";
import { Site, Work, siteOf } from "./lib/model.js";
import { failedGitlabJobs } from "./sources.js";
import { readSettings, refresh, setWork } from "./store.js";

/** The only addresses a click opens. A web page opens, never a file or an app */
const WEB_ADDRESS = /^https:\/\//i;
const Opener = Object.freeze({ LINUX: "xdg-open", OTHER: "open" });
const LINUX = "linux";
const NEW_SPACE = "space.new";
/** The tab each agent starts in */
const AgentTab = Object.freeze({ CONFLICTS: "conflicts", PIPELINE: "pipeline" });
const NOTICE_MS = 3_000;
const Level = Object.freeze({ SUCCESS: "success", ERROR: "error" });
/** The notices and errors the actions give */
const Notice = Object.freeze({
  OPEN_FAILED: "Could not open {url}",
  REBASED: "Rebased {name} on {base}",
  REBASING: "{site} is rebasing {name} on {base}",
  REBASE_FAILED: "Could not rebase {name}",
  ENDED_WITH: "{tool} ended with code {code}",
  NO_AGENT: "No agent installed: name one in the panel's settings (agent)",
  MERGED: "Merged {name} into {base}",
  QUEUED: "Added {name} to the merge queue of {base}",
  MERGE_FAILED: "Could not merge {name}",
  AGENT_FAILED: "Could not start an agent on {name}",
  REVIEWER_ADDED: "Asked {reviewer} to review {name}",
  REVIEWER_REMOVED: "Took {reviewer} off the reviewers of {name}",
  REVIEWERS_FAILED: "Could not change the reviewers of {name}",
});

/** The flag of each GitHub merge method, as GitHub names the method */
const MERGE_FLAGS = Object.freeze({ MERGE: "--merge", SQUASH: "--squash", REBASE: "--rebase" });
/** What `gh` says when the base branch takes pull requests through a merge queue instead of merging them at once */
const MERGE_QUEUE = /merge queue/i;
const PUT = "PUT";
/** What glab puts before a username to add it to a merge request's reviewers, or to take it off */
const GlabReviewer = Object.freeze({ ADD: "+", REMOVE: "-" });

/** @param {string} url */
export function openPage(url) {
  if (!WEB_ADDRESS.test(url)) return;
  const opener = window()?.platform === LINUX ? Opener.LINUX : Opener.OTHER;
  exec(opener, [url]).catch(() => notify({ title: fill(Notice.OPEN_FAILED, { url }), level: Level.ERROR }));
}

/** @param {unknown} error */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

/** @param {Pull} pull */
function nameOf(pull) {
  return `${pull.repo}${reference(pull)}`;
}

/**
 * Runs `gh` or `glab` and resolves with what it printed. Rejects with the first line of its errors, or with its code
 * when it printed none
 * @param {[string, string[]]} command
 */
async function runTool([tool, args]) {
  const result = await exec(tool, args, { timeout: GH_TIMEOUT_MS * 2 });
  if (result.code !== 0) {
    const ended = fill(Notice.ENDED_WITH, { tool, code: String(result.code) });
    throw new Error(result.stderr.trim().split("\n")[0] || ended);
  }
  return `${result.stdout}${result.stderr}`;
}

/**
 * The command that rebases the branch, GitHub's "Update branch" with rebase or GitLab's rebase
 * @param {Pull} pull
 * @return {[string, string[]]}
 */
function rebaseCommand(pull) {
  return siteOf(pull) === Site.GITLAB ? [Tool.GLAB, ["mr", "rebase", String(pull.number), "-R", projectUrl(pull)]]
    : [Tool.GH, ["pr", "update-branch", pull.url, "--rebase"]];
}

/**
 * Rebases the branch on its base, then reads the list again. GitLab rebases in the background
 * @param {Pull} pull
 */
export async function rebase(pull) {
  setWork(pull.url, Work.REBASING);
  try {
    await runTool(rebaseCommand(pull));
    const values = { site: siteName(pull), name: nameOf(pull), base: pull.base };
    const title = fill(siteOf(pull) === Site.GITLAB ? Notice.REBASING : Notice.REBASED, values);
    notify({ title, level: Level.SUCCESS, timeout: NOTICE_MS });
  } catch (error) {
    notify({ title: fill(Notice.REBASE_FAILED, { name: nameOf(pull) }), body: messageOf(error), level: Level.ERROR });
  } finally {
    setWork(pull.url, null);
    await refresh(true);
  }
}

/**
 * The command that merges the pull request, only if its head is still the commit the panel read. GitHub takes the
 * user's merge method on the repository, the one its own button offers first. GitLab's merge API applies the
 * project's merge method and commit template, and the merge request's own squash and branch deletion
 * @param {Pull} pull
 * @return {[string, string[]]}
 */
function mergeCommand(pull) {
  const sha = String(pull.headSha);
  if (siteOf(pull) === Site.GITLAB) {
    const path = `projects/${encodeURIComponent(pull.nameWithOwner)}/merge_requests/${pull.number}/merge`;
    return [Tool.GLAB, ["api", "--method", PUT, "--hostname", hostOf(pull), path, "-f", `sha=${sha}`]];
  }
  const method = MERGE_FLAGS[/** @type {keyof typeof MERGE_FLAGS} */ (pull.mergeMethod)] ?? MERGE_FLAGS.MERGE;
  return [Tool.GH, ["pr", "merge", pull.url, method, "--match-head-commit", sha]];
}

/**
 * Merges the pull request into its base, then reads the list again. A base behind a merge queue takes it in the queue
 * @param {Pull} pull
 */
export async function merge(pull) {
  setWork(pull.url, Work.MERGING);
  try {
    const said = await runTool(mergeCommand(pull));
    const title = fill(MERGE_QUEUE.test(said) ? Notice.QUEUED : Notice.MERGED, { name: nameOf(pull), base: pull.base });
    notify({ title, level: Level.SUCCESS, timeout: NOTICE_MS });
  } catch (error) {
    notify({ title: fill(Notice.MERGE_FAILED, { name: nameOf(pull) }), body: messageOf(error), level: Level.ERROR });
  } finally {
    setWork(pull.url, null);
    await refresh(true);
  }
}

/**
 * The command that asks a reviewer for a review, or takes them off the reviewers
 * @param {Pull} pull
 * @param {string} id the reviewer's login, username or team's "org/slug"
 * @param {boolean} add
 * @return {[string, string[]]}
 */
function reviewerCommand(pull, id, add) {
  if (siteOf(pull) === Site.GITLAB) {
    return [Tool.GLAB, ["mr", "update", String(pull.number), "-R", projectUrl(pull), "--reviewer",
      `${add ? GlabReviewer.ADD : GlabReviewer.REMOVE}${id}`]];
  }
  return [Tool.GH, ["pr", "edit", pull.url, add ? "--add-reviewer" : "--remove-reviewer", id]];
}

/**
 * Asks a reviewer for a review, or takes them off the reviewers, then reads the list again
 * @param {Pull} pull
 * @param {Reviewer} reviewer
 * @param {boolean} add
 * @return {Promise<boolean>} whether the site took the change
 */
export async function changeReviewer(pull, reviewer, add) {
  setWork(pull.url, Work.REVIEWERS);
  const name = nameOf(pull);
  let took = false;
  try {
    await runTool(reviewerCommand(pull, reviewer.id, add));
    const title = fill(add ? Notice.REVIEWER_ADDED : Notice.REVIEWER_REMOVED, { reviewer: reviewer.name, name });
    notify({ title, level: Level.SUCCESS, timeout: NOTICE_MS });
    took = true;
  } catch (error) {
    notify({ title: fill(Notice.REVIEWERS_FAILED, { name }), body: messageOf(error), level: Level.ERROR });
  }
  setWork(pull.url, null);
  await refresh(true);
  return took;
}

/**
 * The agent to start. It is the settings' command, or the agent whose key the settings name, else the first installed
 * agent Herdr knows
 * @param {Settings} settings
 */
async function agentCommand(settings) {
  const named = settings.agent;
  if (Array.isArray(named) && named.length) return named;
  const agents = await knownAgents().catch(() => /** @type {Awaited<ReturnType<typeof knownAgents>>} */ ([]));
  const chosen = (typeof named === "string" && named ? agents.find((agent) => agent.key === named) : null)
    ?? agents.find((agent) => agent.installed);
  if (!chosen) throw new Error(Notice.NO_AGENT);
  return chosen.run;
}

/**
 * Starts an agent in a new space on the pull request's branch. The card shows the work until Herdr makes the space
 * @param {Pull} pull
 * @param {string} work one of Work
 * @param {string} tab
 * @param {(settings: Settings, folder: string) => Promise<string>} prepare readies the checkout and returns the agent's
 *   first message
 */
async function startAgent(pull, work, tab, prepare) {
  setWork(pull.url, work);
  try {
    const settings = readSettings();
    const argv = await agentCommand(settings);
    const folder = await checkoutOf(pull, settings.repos);
    const task = await prepare(settings, folder);
    run(NEW_SPACE, { name: nameOf(pull), folder, tab, argv, task });
  } catch (error) {
    notify({ title: fill(Notice.AGENT_FAILED, { name: nameOf(pull) }), body: messageOf(error), level: Level.ERROR });
  } finally {
    setWork(pull.url, null);
  }
}

/**
 * Hands the pull request's conflicts to an agent, asked to rebase on the base branch, resolve the conflicts and commit,
 * then ask before pushing
 * @param {Pull} pull
 */
export function fixConflicts(pull) {
  return startAgent(pull, Work.CONFLICT_AGENT, AgentTab.CONFLICTS,
    async (settings) => fixPrompt(settings.fixPrompt, pull));
}

/**
 * Hands a failed pipeline to an agent, with the failed jobs and their pipeline in its first message. What the agent
 * commits and pushes adds to the pull request. A worktree made earlier stays on its old commit, so it moves to the
 * branch's latest commit unless it has work of its own
 * @param {Pull} pull
 */
export function fixPipeline(pull) {
  return startAgent(pull, Work.PIPELINE_AGENT, AgentTab.PIPELINE, async (settings, folder) => {
    const failed = siteOf(pull) === Site.GITLAB ? await failedGitlabJobs(pull, settings) : failedGithubJobs(pull);
    await tryGit(folder, ["merge", "--ff-only", `origin/${pull.head}`]);
    return pipelinePrompt(settings.pipelinePrompt, pull, failed);
  });
}
