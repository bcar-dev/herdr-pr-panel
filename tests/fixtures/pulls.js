import { readPull } from "../../mods/pr-panel/lib/github.js";
import { readMergeRequest } from "../../mods/pr-panel/lib/gitlab.js";
import { Tone } from "../../mods/pr-panel/lib/model.js";

/** The moment the fixtures are read at, an hour or more after each of their dates */
export const NOW = Date.parse("2026-12-11T12:00:00Z");
export const PULL_URL = "https://github.com/example/storefront/pull/118";
export const MERGE_URL = "https://gitlab.com/example/catalog/-/merge_requests/491";
export const PIPELINE_ID = "gid://gitlab/Ci::Pipeline/9";
/** The head commits of the sample pull request and merge request, which a merge must still find */
export const HEAD_SHA = "9f2c4e1a7b3d5f6e8a0c2b4d6f8e1a3c5b7d9f0e";
export const MERGE_SHA = "5d8a1f3c7e9b2d4f6a8c0e1b3d5f7a9c2e4b6d8f";

/**
 * One of a pull request's checks as GitHub answers it, a passed GitHub Actions job unless overridden
 * @param {Record<string, unknown>} [overrides]
 */
export function checkRun(overrides = {}) {
  return {
    __typename: "CheckRun", name: "unit", status: "COMPLETED", conclusion: "SUCCESS",
    startedAt: "2026-12-11T09:00:00Z", detailsUrl: "https://github.com/example/storefront/actions/runs/9/job/31",
    checkSuite: { workflowRun: { databaseId: 9, workflow: { databaseId: 7 } } },
    ...overrides,
  };
}

/**
 * A person asked for a review, as GitHub's search answers them
 * @param {string} login
 * @param {string} [name]
 */
export function askedPerson(login, name = "") {
  return { requestedReviewer: { login, name } };
}

/**
 * A team of the example organization asked for a review, as GitHub's search answers it
 * @param {string} name
 * @param {string} [slug]
 */
export function askedTeam(name, slug = name.toLowerCase()) {
  return { requestedReviewer: { name, combinedSlug: `example/${slug}` } };
}

/**
 * GitHub's answer to the teams query for one team with these members
 * @param {...string} logins
 */
export function teamMembers(...logins) {
  return { data: { t0: { team: { members: { nodes: logins.map((login) => ({ login })) } } } } };
}

/**
 * A pull request as GitHub's search answers it, clean, approved and passing unless overridden
 * @param {Record<string, unknown>} [overrides]
 */
export function githubNode(overrides = {}) {
  return {
    number: 118, title: "Retry the payment webhooks", url: PULL_URL, isDraft: false,
    createdAt: "2026-12-09T12:00:00Z", updatedAt: "2026-12-11T10:00:00Z", headRefOid: HEAD_SHA,
    repository: { name: "storefront", nameWithOwner: "example/storefront", owner: { login: "example" },
      viewerPermission: "WRITE", viewerDefaultMergeMethod: "SQUASH" },
    headRepository: { nameWithOwner: "example/storefront" },
    baseRefName: "dev", headRefName: "feature-retry", mergeable: "MERGEABLE", mergeStateStatus: "CLEAN",
    reviewDecision: "APPROVED", reviewRequests: { nodes: [] },
    latestOpinionatedReviews: { nodes: [{ author: { login: "joe" }, state: "APPROVED" }] },
    reviewThreads: { nodes: [{ isResolved: true }] },
    commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS", contexts: { nodes: [checkRun()] } } } }] },
    ...overrides,
  };
}

/**
 * The commits part of a search node, whose last commit has these checks
 * @param {Record<string, unknown>[]} contexts
 * @param {string} [state] the rollup's state
 */
export function withChecks(contexts, state = "SUCCESS") {
  return { nodes: [{ commit: { statusCheckRollup: { state, contexts: { nodes: contexts } } } }] };
}

/**
 * A merge request as GitLab answers it, clean, approved and passing unless overridden
 * @param {Record<string, unknown>} [overrides]
 */
export function mergeRequestNode(overrides = {}) {
  return {
    iid: "491", title: "Stop using the removed group helpers", webUrl: MERGE_URL, draft: false,
    createdAt: "2026-12-10T09:00:00Z", updatedAt: "2026-12-11T10:00:00Z", sourceBranch: "back-7046",
    targetBranch: "dev", sourceProjectId: 7, targetProjectId: 7, conflicts: false, detailedMergeStatus: "MERGEABLE",
    shouldBeRebased: false, approvalsLeft: 0, resolvableDiscussionsCount: 0, resolvedDiscussionsCount: 0,
    diffHeadSha: MERGE_SHA, userPermissions: { canMerge: true },
    project: { fullPath: "example/catalog", path: "catalog" },
    reviewers: { nodes: [{ username: "erika", mergeRequestInteraction: { reviewState: "APPROVED" } }] },
    headPipeline: { id: PIPELINE_ID, status: "SUCCESS", path: "/example/catalog/-/pipelines/9",
      startedAt: "2026-12-11T09:00:00Z", createdAt: "2026-12-11T09:00:00Z" },
    ...overrides,
  };
}

/**
 * A GitHub pull request as the panel reads it, from a search node with these overrides
 * @param {Record<string, unknown>} [overrides] for the search node
 * @param {Partial<Pull>} [read] for the pull request read from it
 * @return {Pull}
 */
export function githubPull(overrides = {}, read = {}) {
  return { ...readPull(githubNode(overrides)), ...read };
}

/**
 * A GitLab merge request as the panel reads it, from a node with these overrides
 * @param {Record<string, unknown>} [overrides] for GitLab's node
 * @param {Partial<Pull>} [read] for the merge request read from it
 * @return {Pull}
 */
export function gitlabPull(overrides = {}, read = {}) {
  return { ...readMergeRequest(mergeRequestNode(overrides)), ...read };
}

/**
 * A check as the panel reads it, a passed job of workflow 7's run 9 unless overridden
 * @param {Partial<Check>} [overrides]
 * @return {Check}
 */
export function check(overrides = {}) {
  return { name: "unit", tone: Tone.OK, url: "https://github.com/example/storefront/actions/runs/9/job/31",
    startedAt: "2026-12-11T11:58:00Z", workflow: 7, run: 9, ...overrides };
}
