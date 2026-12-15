import { gitlabWorkflow, readMergeRequest } from "../gitlab.js";
import { Work } from "../model.js";
import { MINUTE, OWNER, ago } from "./common.js";

/** The made-up projects of the GitLab samples */
const Project = Object.freeze({
  CATALOG: "catalog",
  AUTH: "auth",
  ACCOUNTS: "accounts",
  REWARDS: "rewards",
  LOYALTY: "loyalty",
  EXPORTS: "exports",
  WALLET: "wallet",
  BILLING: "billing",
});

/**
 * The made-up number of each GitLab sample merge request, named for the look it gives the legend. Like a GitHub
 * sample's, it only makes the sample's url, so each must be unique. Its head pipeline takes the same number
 */
const MergeNumber = Object.freeze({
  /** A conflict, while the agent a click started is starting */
  STARTING_AGENT: 301,
  /** A conflict, so a click on its branch square starts an agent that resolves it */
  CONFLICT: 302,
  /** Its pipeline failed */
  FAILED: 303,
  /** Two of its three threads are unresolved, so a click opens the first */
  THREADS: 304,
  /** Its pipeline passed with a manual job left: ready to merge */
  MANUAL_JOB: 305,
  /** Needs one more approval, from either of two reviewers */
  TWO_REVIEWERS: 306,
  /** Needs two more approvals, from five reviewers, of whom the card shows two */
  FIVE_REVIEWERS: 307,
  /** Its pipeline runs, with the time left from how long the project's pipelines take */
  RUNNING: 308,
  /** Needs one more approval, from a group an approval rule names, with nobody of it asked to review */
  GROUP: 309,
});

/**
 * A sample merge request's page
 * @param {string} project
 * @param {number} iid
 */
function mergeUrl(project, iid) {
  return `https://gitlab.com/${OWNER}/${project}/-/merge_requests/${iid}`;
}

/**
 * A GitLab merge request as GitLab answers it, clean, passed and approved unless overridden
 * @param {number} iid
 * @param {string} project
 * @param {string} title
 * @param {Record<string, unknown>} overrides
 * @param {number} now
 */
function mergeRequest(iid, project, title, overrides, now) {
  return readMergeRequest({
    iid: String(iid), title, webUrl: mergeUrl(project, iid), draft: false,
    createdAt: ago(now, 26 * 60), updatedAt: ago(now, 9),
    sourceBranch: `back-${iid}`, targetBranch: "dev", sourceProjectId: 1, targetProjectId: 1, conflicts: false,
    detailedMergeStatus: "MERGEABLE", shouldBeRebased: false, approvalsLeft: 0, resolvableDiscussionsCount: 0,
    resolvedDiscussionsCount: 0, project: { fullPath: `${OWNER}/${project}`, path: project },
    reviewers: { nodes: [reviewer("Erika Mustermann", "APPROVED")] },
    headPipeline: pipeline(project, iid, "SUCCESS", 30, now),
    ...overrides,
  });
}

/**
 * A merge request's head pipeline
 * @param {string} project
 * @param {number} iid
 * @param {string} status
 * @param {number} minutes since it started
 * @param {number} now
 */
function pipeline(project, iid, status, minutes, now) {
  return { id: `gid://gitlab/Ci::Pipeline/${iid}`, status, path: `/${OWNER}/${project}/-/pipelines/${iid}`,
    startedAt: ago(now, minutes), createdAt: ago(now, minutes) };
}

/**
 * A merge request's reviewer
 * @param {string} name
 * @param {string} [state]
 */
function reviewer(name, state = "UNREVIEWED") {
  return { username: name.toLowerCase().replace(/ /g, "."), name, mergeRequestInteraction: { reviewState: state } };
}

/**
 * The samples with a conflict: one a click can hand to an agent, and one whose agent is starting
 * @param {number} now
 */
function conflictSamples(now) {
  return [
    mergeRequest(MergeNumber.CONFLICT, Project.CATALOG, "Conflict: a click starts an agent that resolves it",
      { conflicts: true }, now),
    mergeRequest(MergeNumber.STARTING_AGENT, Project.CATALOG, "Starting an agent, after a click on Conflict",
      { conflicts: true }, now),
  ];
}

/**
 * The samples whose pipeline gate shows: failed, passed with a manual job left, and running
 * @param {number} now
 */
function pipelineSamples(now) {
  return [
    mergeRequest(MergeNumber.FAILED, Project.AUTH, "Failed pipeline",
      { headPipeline: pipeline(Project.AUTH, MergeNumber.FAILED, "FAILED", 40, now) }, now),
    mergeRequest(MergeNumber.MANUAL_JOB, Project.REWARDS, "Ready to merge: GitLab pipeline, a manual job left", {
      headPipeline: pipeline(Project.REWARDS, MergeNumber.MANUAL_JOB, "MANUAL", 30, now) }, now),
    mergeRequest(MergeNumber.RUNNING, Project.WALLET, "Pipeline running, with the time left", {
      headPipeline: pipeline(Project.WALLET, MergeNumber.RUNNING, "RUNNING", 3, now) }, now),
  ];
}

/**
 * The samples whose threads or reviews gate shows: unresolved threads, approvals waited on from two or five people, and
 * an approval waited on from a group nobody of which is asked
 * @param {number} now
 */
function reviewSamples(now) {
  return [
    mergeRequest(MergeNumber.THREADS, Project.ACCOUNTS, "Unresolved threads: a click opens the first",
      { resolvableDiscussionsCount: 3, resolvedDiscussionsCount: 1 }, now),
    mergeRequest(MergeNumber.TWO_REVIEWERS, Project.LOYALTY, "Waiting for approval: two reviewers", { approvalsLeft: 1,
      reviewers: { nodes: [reviewer("Erika M"), reviewer("Max M")] } }, now),
    mergeRequest(MergeNumber.FIVE_REVIEWERS, Project.EXPORTS, "Waiting for approval: five reviewers, two shown", {
      approvalsLeft: 2, reviewers: { nodes: [reviewer("Erika M"), reviewer("Max M"), reviewer("Richard R"),
        reviewer("Fred B"), reviewer("Jane D")] } }, now),
    mergeRequest(MergeNumber.GROUP, Project.BILLING, "Waiting for approval: a group's rule, nobody of it asked", {
      approvalsLeft: 1, approvalState: { rules: [{ approved: false, groups: { nodes: [{ name: "platform" }] } }] } },
    now),
  ];
}

/**
 * The GitLab samples, the agent starting on one of them, and how long the running pipeline's project takes
 * @param {number} now
 * @return {{ pulls: Pull[], work: Record<string, string>, durations: Record<string, number> }}
 */
export function gitlabSamples(now) {
  return {
    pulls: [...conflictSamples(now), ...pipelineSamples(now), ...reviewSamples(now)],
    work: { [mergeUrl(Project.CATALOG, MergeNumber.STARTING_AGENT)]: Work.CONFLICT_AGENT },
    durations: { [gitlabWorkflow(`${OWNER}/${Project.WALLET}`)]: 8 * MINUTE },
  };
}
