import { batchAnswers, batchQuery } from "./graphql.js";
import { Decision, Mergeable, MergeState, Site, Tone, Verdict } from "./model.js";
import { gitlabOrigin } from "./links.js";

/** GitLab's GraphQL query for the merge requests assigned to you, with everything the gates need */
export const GITLAB_QUERY = `{
  currentUser {
    username
    assignedMergeRequests(state: opened, first: 50) { nodes {
      iid title webUrl draft createdAt updatedAt sourceBranch targetBranch sourceProjectId targetProjectId
      conflicts detailedMergeStatus shouldBeRebased approvalsLeft diffHeadSha userPermissions { canMerge }
      resolvableDiscussionsCount resolvedDiscussionsCount
      project { fullPath path }
      reviewers(first: 20) { nodes {
        username name mergeRequestInteraction { reviewState applicableApprovalRules { approved } }
      } }
      approvalState { rules { approved type groups { nodes { name } } users { nodes { username name } } } }
      headPipeline { id status path startedAt createdAt }
    } }
  }
}`;

/** A reviewer's state on a merge request */
const ReviewState = Object.freeze({
  APPROVED: "APPROVED", REQUESTED_CHANGES: "REQUESTED_CHANGES", UNREVIEWED: "UNREVIEWED",
});

/**
 * The reviewer states that are a verdict, as a pull request's review states
 * @type {Lookup<string>}
 */
const VERDICTS = Object.freeze({
  [ReviewState.APPROVED]: Verdict.APPROVED,
  [ReviewState.REQUESTED_CHANGES]: Verdict.CHANGES_REQUESTED,
});

/** What GitLab reports about whether a merge request merges */
const MergeStatus = Object.freeze({
  CONFLICT: "CONFLICT", NEED_REBASE: "NEED_REBASE", BLOCKED_STATUS: "BLOCKED_STATUS",
  REQUESTED_CHANGES: "REQUESTED_CHANGES",
});

const PipelineStatus = Object.freeze({
  SUCCESS: "SUCCESS", MANUAL: "MANUAL", SKIPPED: "SKIPPED", CANCELED: "CANCELED", CANCELING: "CANCELING",
  FAILED: "FAILED",
});

/**
 * A pipeline's status as a gate tone. A pipeline paused on a manual job has passed what runs by itself. Any other
 * status runs
 * @type {Lookup<string>}
 */
const PIPELINE_TONES = Object.freeze({
  [PipelineStatus.SUCCESS]: Tone.OK, [PipelineStatus.MANUAL]: Tone.OK, [PipelineStatus.SKIPPED]: Tone.OK,
  [PipelineStatus.CANCELED]: Tone.OK, [PipelineStatus.CANCELING]: Tone.OK, [PipelineStatus.FAILED]: Tone.FAILED,
});

/** The type of the approval rule any member may approve, which GitLab leaves out of a reviewer's own rules */
const ANY_APPROVER = "ANY_APPROVER";

/** The name of a merge request's one check, its head pipeline */
const PIPELINE_CHECK = "pipeline";
/** The prefix of a workflow id that stands for a project's pipelines, followed by the project's path */
const WORKFLOW_PREFIX = "gitlab:";
/** The prefixes of the aliases in the threads and durations queries, as in t0, t1, d0 and d1 */
const THREADS_ALIAS = "t";
const DURATIONS_ALIAS = "d";

/**
 * The workflow id of a project's pipelines
 * @param {string} fullPath
 */
export function gitlabWorkflow(fullPath) {
  return `${WORKFLOW_PREFIX}${fullPath}`;
}

/**
 * The project whose pipelines a workflow id stands for. Null for a GitHub workflow
 * @param {string} workflow
 */
export function workflowProject(workflow) {
  return workflow.startsWith(WORKFLOW_PREFIX) ? workflow.slice(WORKFLOW_PREFIX.length) : null;
}

/**
 * The reviewers, each with whether they may approve one of the rules not approved yet
 * @param {any} node
 * @return {{ login: string, name: string, state: string, open: boolean }[]}
 */
function readReviewers(node) {
  return (node.reviewers?.nodes ?? []).map((/** @type {any} */ reviewer) => ({
    login: reviewer.username,
    name: reviewer.name || reviewer.username,
    state: reviewer.mergeRequestInteraction?.reviewState ?? ReviewState.UNREVIEWED,
    open: (reviewer.mergeRequestInteraction?.applicableApprovalRules ?? [])
      .some((/** @type {any} */ rule) => !rule.approved),
  }));
}

/**
 * Whom the approvals left wait on: the groups and people of each approval rule not approved yet. A rule anyone may
 * approve names nobody
 * @param {any[]} rules the rules not approved yet
 * @return {string[]}
 */
function readApprovers(rules) {
  return [...new Set(rules.flatMap((/** @type {any} */ rule) => [
    ...(rule.groups?.nodes ?? []).map((/** @type {any} */ group) => group.name),
    ...(rule.users?.nodes ?? []).map((/** @type {any} */ user) => user.name || user.username),
  ]))];
}

/**
 * Whether the branch merges. GitLab checks a merge only when asked, so an unchecked merge counts as clean unless GitLab
 * already knows of a conflict
 * @param {any} node
 */
function mergeableOf(node) {
  const conflicts = node.conflicts || node.detailedMergeStatus === MergeStatus.CONFLICT;
  return conflicts ? Mergeable.CONFLICTING : Mergeable.MERGEABLE;
}

/**
 * How the branch stands. It is behind only when the project merges fast-forward and so needs a rebase, since a merge
 * commit accepts a diverged branch
 * @param {any} node
 */
function mergeStateOf(node) {
  const status = node.detailedMergeStatus;
  if (status === MergeStatus.NEED_REBASE || node.shouldBeRebased) return MergeState.BEHIND;
  return status === MergeStatus.BLOCKED_STATUS ? MergeState.BLOCKED : MergeState.CLEAN;
}

/**
 * @param {any} node
 * @param {string} fullPath
 * @return {Check[]}
 */
function readPipeline(node, fullPath) {
  const pipeline = node.headPipeline;
  if (!pipeline) return [];
  return [{
    name: PIPELINE_CHECK,
    tone: PIPELINE_TONES[pipeline.status] ?? Tone.RUNNING,
    url: pipeline.path ? `${gitlabOrigin(node.webUrl)}${pipeline.path}` : null,
    startedAt: pipeline.startedAt ?? pipeline.createdAt ?? null,
    workflow: gitlabWorkflow(fullPath),
    run: pipeline.id ?? null,
    manual: pipeline.status === PipelineStatus.MANUAL,
  }];
}

/**
 * Reads one merge request from the answer to GITLAB_QUERY, in a pull request's shape. It waits on reviewers when the
 * rules require approvals, or, with no rule, when reviewers were asked and nobody approved yet. Approvals left chase
 * only the reviewers who may approve a rule not approved yet, everyone when that rule is anyone's
 * @param {any} node
 * @return {Pull}
 */
export function readMergeRequest(node) {
  const fullPath = node.project.fullPath;
  const reviewers = readReviewers(node);
  const reviews = reviewers.flatMap((reviewer) => (VERDICTS[reviewer.state]
    ? [{ login: reviewer.login, state: VERDICTS[reviewer.state] }] : []));
  const approvalsLeft = Number(node.approvalsLeft) || 0;
  const approved = reviews.some((review) => review.state === Verdict.APPROVED);
  const open = (node.approvalState?.rules ?? []).filter((/** @type {any} */ rule) => !rule.approved);
  const anyone = !approvalsLeft || !open.length || open.some((/** @type {any} */ rule) => rule.type === ANY_APPROVER);
  const unreviewed = reviewers.filter((reviewer) => !VERDICTS[reviewer.state] && (anyone || reviewer.open))
    .map((reviewer) => reviewer.name);
  const waiting = approvalsLeft > 0 || (!approved && unreviewed.length > 0);
  const changes = node.detailedMergeStatus === MergeStatus.REQUESTED_CHANGES
    || reviews.some((review) => review.state === Verdict.CHANGES_REQUESTED);
  const total = Number(node.resolvableDiscussionsCount) || 0;
  return {
    url: node.webUrl,
    number: Number(node.iid),
    title: node.title,
    repo: node.project.path,
    owner: fullPath.split("/").slice(0, -1).join("/"),
    nameWithOwner: fullPath,
    fork: node.sourceProjectId !== node.targetProjectId,
    base: node.targetBranch,
    head: node.sourceBranch,
    draft: Boolean(node.draft),
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    mergeable: mergeableOf(node),
    mergeState: mergeStateOf(node),
    reviewDecision: changes ? Decision.CHANGES_REQUESTED : approvalsLeft > 0 ? Decision.REVIEW_REQUIRED
      : approved ? Decision.APPROVED : null,
    reviews,
    requested: waiting ? unreviewed : [],
    threads: { total, open: Math.max(0, total - (Number(node.resolvedDiscussionsCount) || 0)) },
    firstThread: null,
    rollup: node.headPipeline?.status ?? null,
    checks: readPipeline(node, fullPath),
    behind: null,
    site: Site.GITLAB,
    approvalsLeft,
    approvers: readApprovers(open),
    headSha: node.diffHeadSha ?? null,
    canMerge: Boolean(node.userPermissions?.canMerge),
    mergeMethod: null,
  };
}

/**
 * The query for the discussions of the merge requests with unresolved threads, to link the first thread. Null when no
 * merge request has one
 * @param {Pull[]} pulls
 */
export function gitlabThreadsQuery(pulls) {
  return batchQuery(THREADS_ALIAS, pulls.map((pull) => (pull.site === Site.GITLAB && pull.threads.open > 0
    ? `project(fullPath: ${JSON.stringify(pull.nameWithOwner)}) {`
      + ` mergeRequest(iid: ${JSON.stringify(String(pull.number))}) {`
      + " discussions(first: 100) { nodes { resolvable resolved notes(first: 1) { nodes { url } } } } } }"
    : null)));
}

/**
 * Sets each merge request's first unresolved thread from the answer to gitlabThreadsQuery
 * @param {Pull[]} pulls
 * @param {any} answer
 */
export function readGitlabThreads(pulls, answer) {
  const answers = batchAnswers(answer, THREADS_ALIAS, pulls.length);
  pulls.forEach((pull, nth) => {
    const discussions = answers[nth]?.mergeRequest?.discussions?.nodes ?? [];
    const open = discussions.find((/** @type {any} */ discussion) => discussion.resolvable && !discussion.resolved);
    if (open) pull.firstThread = open.notes?.nodes?.[0]?.url ?? null;
  });
}

/**
 * The query for a pipeline's failed jobs
 * @param {string} fullPath the project's path, such as "group/app"
 * @param {string} id the pipeline's global id, such as "gid://gitlab/Ci::Pipeline/12"
 */
export function failedJobsQuery(fullPath, id) {
  return `{ project(fullPath: ${JSON.stringify(fullPath)}) { pipeline(id: ${JSON.stringify(id)}) {`
    + " jobs(statuses: [FAILED]) { nodes { name webPath allowFailure } } } } }";
}

/**
 * The failed jobs' pages from the answer to failedJobsQuery, leaving out the jobs allowed to fail
 * @param {any} answer
 * @param {string} origin such as "https://gitlab.com"
 * @return {string[]}
 */
export function readFailedJobs(answer, origin) {
  return (answer?.data?.project?.pipeline?.jobs?.nodes ?? [])
    .filter((/** @type {any} */ job) => !job.allowFailure)
    .map((/** @type {any} */ job) => (job.webPath ? `${origin}${job.webPath}` : job.name));
}

/**
 * The query for how long each project's last passed merge request pipelines took. Null with no project
 * @param {string[]} projects their paths
 * @param {number} count pipelines per project
 */
export function pipelineDurationsQuery(projects, count) {
  return batchQuery(DURATIONS_ALIAS, projects.map((project) => `project(fullPath: ${JSON.stringify(project)}) {`
    + ` pipelines(status: SUCCESS, source: "merge_request_event", first: ${count}) { nodes { duration } } }`));
}

/**
 * Each project's pipeline lengths, in seconds, from the answer to pipelineDurationsQuery, in the projects' order
 * @param {any} answer
 * @param {string[]} projects
 * @return {number[][]}
 */
export function readPipelineDurations(answer, projects) {
  return batchAnswers(answer, DURATIONS_ALIAS, projects.length).map((project) => (project?.pipelines?.nodes ?? [])
    .map((/** @type {any} */ pipeline) => pipeline.duration));
}
