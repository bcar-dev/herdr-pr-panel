import { batchAnswers, batchQuery } from "./graphql.js";
import { Decision, Mergeable, MergeState, Site, Tone, Verdict } from "./model.js";
import { gitlabOrigin } from "./links.js";

export const GITLAB_QUERY = `{
  currentUser {
    username
    assignedMergeRequests(state: opened, first: 50) { nodes {
      iid title webUrl draft updatedAt sourceBranch targetBranch sourceProjectId targetProjectId
      conflicts detailedMergeStatus shouldBeRebased approvalsLeft diffHeadSha userPermissions { canMerge }
      resolvableDiscussionsCount resolvedDiscussionsCount
      project { fullPath path }
      reviewers(first: 20) { nodes {
        username name bot mergeRequestInteraction { reviewState applicableApprovalRules { approved } }
      } }
      approvalState { rules { approved type groups { nodes { name } } users { nodes { username name } } } }
      headPipeline { id status path startedAt createdAt }
    } }
  }
}`;

const ReviewState = Object.freeze({
  APPROVED: "APPROVED", REQUESTED_CHANGES: "REQUESTED_CHANGES", UNREVIEWED: "UNREVIEWED",
});

/** @type {Lookup<string>} */
const VERDICTS = Object.freeze({
  [ReviewState.APPROVED]: Verdict.APPROVED,
  [ReviewState.REQUESTED_CHANGES]: Verdict.CHANGES_REQUESTED,
});

const MergeStatus = Object.freeze({
  CONFLICT: "CONFLICT", NEED_REBASE: "NEED_REBASE", BLOCKED_STATUS: "BLOCKED_STATUS",
  REQUESTED_CHANGES: "REQUESTED_CHANGES",
});

const PipelineStatus = Object.freeze({
  SUCCESS: "SUCCESS", MANUAL: "MANUAL", SKIPPED: "SKIPPED", CANCELED: "CANCELED", CANCELING: "CANCELING",
  FAILED: "FAILED",
});

/**
 * A pipeline paused on a manual job has passed what runs by itself
 * @type {Lookup<string>}
 */
const PIPELINE_TONES = Object.freeze({
  [PipelineStatus.SUCCESS]: Tone.OK, [PipelineStatus.MANUAL]: Tone.OK, [PipelineStatus.SKIPPED]: Tone.OK,
  [PipelineStatus.CANCELED]: Tone.OK, [PipelineStatus.CANCELING]: Tone.OK, [PipelineStatus.FAILED]: Tone.FAILED,
});

/** The type of the approval rule any member may approve, which GitLab leaves out of a reviewer's own rules */
const ANY_APPROVER = "ANY_APPROVER";

const CANDIDATES = 100;

const PIPELINE_CHECK = "pipeline";
const WORKFLOW_PREFIX = "gitlab:";
const DURATIONS_ALIAS = "d";

/** @param {string} fullPath */
export function gitlabWorkflow(fullPath) {
  return `${WORKFLOW_PREFIX}${fullPath}`;
}

/**
 * Null for a GitHub workflow
 * @param {string} workflow
 */
export function workflowProject(workflow) {
  return workflow.startsWith(WORKFLOW_PREFIX) ? workflow.slice(WORKFLOW_PREFIX.length) : null;
}

/**
 * @param {any} node
 * @return {{ login: string, name: string, bot: boolean, state: string, open: boolean }[]}
 */
function readReviewers(node) {
  return (node.reviewers?.nodes ?? []).map((/** @type {any} */ reviewer) => ({
    login: reviewer.username,
    name: reviewer.name || reviewer.username,
    bot: Boolean(reviewer.bot),
    state: reviewer.mergeRequestInteraction?.reviewState ?? ReviewState.UNREVIEWED,
    open: (reviewer.mergeRequestInteraction?.applicableApprovalRules ?? [])
      .some((/** @type {any} */ rule) => !rule.approved),
  }));
}

/**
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
 * GitLab checks a merge only when asked, so an unchecked merge counts as clean unless GitLab already knows of a
 * conflict
 * @param {any} node
 */
function mergeableOf(node) {
  const conflicts = node.conflicts || node.detailedMergeStatus === MergeStatus.CONFLICT;
  return conflicts ? Mergeable.CONFLICTING : Mergeable.MERGEABLE;
}

/**
 * Behind only when the project merges fast-forward and so needs a rebase, since a merge commit accepts a diverged
 * branch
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
    updatedAt: node.updatedAt,
    mergeable: mergeableOf(node),
    mergeState: mergeStateOf(node),
    reviewDecision: changes ? Decision.CHANGES_REQUESTED : approvalsLeft > 0 ? Decision.REVIEW_REQUIRED
      : approved ? Decision.APPROVED : null,
    reviews,
    requested: waiting ? unreviewed : [],
    threads: { total, open: Math.max(0, total - (Number(node.resolvedDiscussionsCount) || 0)) },
    checks: readPipeline(node, fullPath),
    behind: null,
    site: Site.GITLAB,
    approvalsLeft,
    approvers: readApprovers(open),
    headSha: node.diffHeadSha ?? null,
    canMerge: Boolean(node.userPermissions?.canMerge),
    mergeMethod: null,
    reviewers: reviewers.map((reviewer) => ({ name: reviewer.name, id: reviewer.login, group: reviewer.bot })),
  };
}

/**
 * @param {string} fullPath the project's path, such as "group/app"
 * @param {string} id the pipeline's global id, such as "gid://gitlab/Ci::Pipeline/12"
 */
export function failedJobsQuery(fullPath, id) {
  return `{ project(fullPath: ${JSON.stringify(fullPath)}) { pipeline(id: ${JSON.stringify(id)}) {`
    + " jobs(statuses: [FAILED]) { nodes { name webPath allowFailure } } } } }";
}

/**
 * Leaves out the jobs allowed to fail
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
 * Null with no project
 * @param {string[]} projects their paths
 * @param {number} count pipelines per project
 */
export function pipelineDurationsQuery(projects, count) {
  return batchQuery(DURATIONS_ALIAS, projects.map((project) => `project(fullPath: ${JSON.stringify(project)}) {`
    + ` pipelines(status: SUCCESS, source: "merge_request_event", first: ${count}) { nodes { duration } } }`));
}

/**
 * In seconds, in the projects' order
 * @param {any} answer
 * @param {string[]} projects
 * @return {number[][]}
 */
export function readPipelineDurations(answer, projects) {
  return batchAnswers(answer, DURATIONS_ALIAS, projects.length).map((project) => (project?.pipelines?.nodes ?? [])
    .map((/** @type {any} */ pipeline) => pipeline.duration));
}

/** @param {Pull} pull */
export function gitlabCandidatesQuery(pull) {
  return `{ project(fullPath: ${JSON.stringify(pull.nameWithOwner)}) {`
    + ` projectMembers(first: ${CANDIDATES}) { nodes { user { username name bot } } } } }`;
}

/**
 * @param {any} answer
 * @return {Reviewer[]}
 */
export function readGitlabCandidates(answer) {
  return (answer?.data?.project?.projectMembers?.nodes ?? []).map((/** @type {any} */ member) => member?.user)
    .filter((/** @type {any} */ user) => user?.username)
    .map((/** @type {any} */ user) => ({
      name: user.name || user.username, id: user.username, group: Boolean(user.bot),
    }));
}
