import { DURATION_TTL_MS } from "./config.js";
import { MissingTool, githubApi, githubGraphql, gitlabGraphql } from "./cli.js";
import { LEARNED_RUNS, median, workflowsToLearn } from "./lib/durations.js";
import { PULLS_QUERY, behindQuery, passedRunsPath, readBehind, readPull, runLengths } from "./lib/github.js";
import {
  GITLAB_QUERY, failedJobsQuery, gitlabThreadsQuery, pipelineDurationsQuery, readFailedJobs, readGitlabThreads,
  readMergeRequest, readPipelineDurations, workflowProject,
} from "./lib/gitlab.js";
import { gitlabOrigin } from "./lib/links.js";
import { siteOf } from "./lib/model.js";

const SECOND_MS = 1000;
/** The length stored when the site cannot tell it. The card then shows no time left until the next try */
const UNKNOWN_LENGTH = 0;

/**
 * @typedef {{ pulls: Pull[], login: string | null }} Reading
 * @typedef {Reading & { error: string | null, missing: boolean }} SiteReading
 * @typedef {Record<string, { ms: number, at: number }>} LengthCache each workflow's median length, by workflow id, and
 *   when it was learned
 */

/**
 * How far each pull request is behind its base. The count stays unknown when GitHub cannot tell, for a branch deleted
 * since the search or a repository the login cannot compare
 * @param {Pull[]} pulls
 */
async function readBehindCounts(pulls) {
  const query = behindQuery(pulls);
  if (!query) return;
  try {
    const behind = readBehind(pulls, await githubGraphql(query));
    for (const pull of pulls) pull.behind = behind[pull.url] ?? null;
  } catch {
    return;
  }
}

/**
 * The pull requests GitHub's search finds, with how far each is behind its base
 * @param {Settings} settings
 * @return {Promise<Reading>}
 */
export async function readGithub(settings) {
  const answer = await githubGraphql(PULLS_QUERY, { q: settings.search });
  const pulls = (answer.data?.search?.nodes ?? []).filter((/** @type {any} */ node) => node?.url).map(readPull);
  await readBehindCounts(pulls);
  return { pulls, login: answer.data?.viewer?.login ?? null };
}

/**
 * Where each merge request's first open thread is. When GitLab cannot tell, the threads gate opens the merge request
 * itself
 * @param {Pull[]} pulls
 * @param {Settings} settings
 */
async function readThreads(pulls, settings) {
  const query = gitlabThreadsQuery(pulls);
  if (!query) return;
  try {
    readGitlabThreads(pulls, await gitlabGraphql(query, settings.gitlabHost));
  } catch {
    return;
  }
}

/**
 * The merge requests assigned to you on GitLab
 * @param {Settings} settings
 * @return {Promise<Reading>}
 */
export async function readGitlab(settings) {
  const answer = await gitlabGraphql(GITLAB_QUERY, settings.gitlabHost);
  const nodes = answer.data?.currentUser?.assignedMergeRequests?.nodes ?? [];
  const pulls = nodes.filter((/** @type {any} */ node) => node?.webUrl).map(readMergeRequest);
  await readThreads(pulls, settings);
  return { pulls, login: answer.data?.currentUser?.username ?? null };
}

/**
 * Reads one site, keeping what it read last time when it fails now
 * @param {Promise<Reading>} reading
 * @param {string} site
 * @param {StoreData | null} previous
 * @return {Promise<SiteReading>}
 */
export async function settle(reading, site, previous) {
  try {
    return { ...(await reading), error: null, missing: false };
  } catch (error) {
    return { pulls: (previous?.pulls ?? []).filter((pull) => siteOf(pull) === site), login: null,
      error: error instanceof Error ? error.message : String(error), missing: error instanceof MissingTool };
  }
}

/**
 * How long GitLab projects' pipelines take, as the median of each project's last passed merge request pipelines
 * @param {string[]} workflows
 * @param {Settings} settings
 * @return {Promise<Record<string, number>>} each workflow's length in ms, by workflow id
 */
async function learnGitlabLengths(workflows, settings) {
  if (!workflows.length) return {};
  const projects = workflows.map((workflow) => /** @type {string} */ (workflowProject(workflow)));
  const unknown = Object.fromEntries(workflows.map((workflow) => [workflow, UNKNOWN_LENGTH]));
  try {
    const answer = await gitlabGraphql(pipelineDurationsQuery(projects, LEARNED_RUNS), settings.gitlabHost);
    const seconds = readPipelineDurations(answer, projects);
    return Object.fromEntries(workflows.map((workflow, nth) => [workflow, (median(seconds[nth]) ?? 0) * SECOND_MS]));
  } catch {
    return unknown;
  }
}

/**
 * How long a GitHub workflow takes, as the median of its last passed runs
 * @param {string} workflow
 * @param {string} repository
 */
async function learnGithubLength(workflow, repository) {
  try {
    return median(runLengths(await githubApi(passedRunsPath(repository, workflow, LEARNED_RUNS)))) ?? UNKNOWN_LENGTH;
  } catch {
    return UNKNOWN_LENGTH;
  }
}

/**
 * Learns how long the running workflows take, for those not learned lately, and returns the cache with them
 * @param {Pull[]} pulls
 * @param {LengthCache} cache
 * @param {Settings} settings
 * @return {Promise<LengthCache>}
 */
export async function learnDurations(pulls, cache, settings) {
  const now = Date.now();
  const wanted = workflowsToLearn(pulls, cache, now, DURATION_TTL_MS);
  if (!wanted.size) return cache;
  const ids = [...wanted.keys()];
  const gitlab = await learnGitlabLengths(ids.filter((id) => workflowProject(id)), settings);
  const github = await Promise.all(ids.filter((id) => !workflowProject(id))
    .map(async (id) => [id, await learnGithubLength(id, /** @type {string} */ (wanted.get(id)))]));
  const learned = { ...gitlab, ...Object.fromEntries(github) };
  return { ...cache, ...Object.fromEntries(Object.entries(learned).map(([id, ms]) => [id, { ms, at: now }])) };
}

/**
 * The failed jobs of a merge request's pipeline, by their pages, and the pipeline's page. The pipeline's page replaces
 * the jobs when GitLab names none or the query fails
 * @param {Pull} pull
 * @param {Settings} settings
 * @return {Promise<FailedJobs>}
 */
export async function failedGitlabJobs(pull, settings) {
  const check = pull.checks[0];
  const pipeline = check?.url ?? `${pull.url}/pipelines`;
  const jobs = check?.run
    ? await gitlabGraphql(failedJobsQuery(pull.nameWithOwner, String(check.run)), settings.gitlabHost)
      .then((answer) => readFailedJobs(answer, gitlabOrigin(pull.url)), () => /** @type {string[]} */ ([]))
    : [];
  return { jobs: jobs.length ? jobs : [pipeline], pipelines: [pipeline] };
}
