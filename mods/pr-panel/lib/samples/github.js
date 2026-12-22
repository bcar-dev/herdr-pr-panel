import { readPull } from "../github.js";
import { Decision, MergeState, Mergeable, Verdict, Work } from "../model.js";
import { OWNER, ago } from "./common.js";

const REPO = "storefront";

/**
 * The number makes the sample's url, which tells the work under way on one sample from another, so each must be unique
 */
const PullNumber = Object.freeze({
  BEHIND: 201,
  REBASING: 202,
  CHANGES: 203,
  READY: 204,
  NO_REVIEWER: 205,
  CHECKING: 206,
  NOTHING_TO_CHECK: 207,
  DRAFT: 208,
  EVERYTHING: 209,
  BEHIND_AND_RUNNING: 210,
  BLOCKED: 211,
  MERGING: 212,
});

/** @param {number} number */
function pullUrl(number) {
  return `https://github.com/${OWNER}/${REPO}/pull/${number}`;
}

/**
 * @param {number} number
 * @param {string} title
 * @param {Record<string, unknown>} overrides
 * @param {number} now
 */
function pull(number, title, overrides, now) {
  return readPull({
    number, title, url: pullUrl(number), isDraft: false,
    updatedAt: ago(now, 20),
    repository: { name: REPO, nameWithOwner: `${OWNER}/${REPO}`, owner: { login: OWNER } },
    headRepository: { nameWithOwner: `${OWNER}/${REPO}` }, baseRefName: "dev", headRefName: `feature-${number}`,
    mergeable: Mergeable.MERGEABLE, mergeStateStatus: MergeState.CLEAN, reviewDecision: Decision.APPROVED,
    reviewRequests: { nodes: [] },
    latestOpinionatedReviews: { nodes: [{ author: { login: "joe" }, state: Verdict.APPROVED }] },
    reviewThreads: { nodes: [{ isResolved: true }] },
    commits: rollup(["unit", "lint"].map((name) => checkRun(name, { status: "COMPLETED",
      conclusion: "SUCCESS", detailsUrl: `https://github.com/${OWNER}/${REPO}/actions` }, 30, now))),
    ...overrides,
  });
}

/**
 * @param {string} name
 * @param {Record<string, unknown>} fields its status, its conclusion and its page
 * @param {number} minutes since it started
 * @param {number} now
 * @return {Record<string, unknown>}
 */
function checkRun(name, fields, minutes, now) {
  return { __typename: "CheckRun", name, startedAt: ago(now, minutes), detailsUrl: null, checkSuite: null, ...fields };
}

/** @param {Record<string, unknown>[]} runs */
function rollup(runs) {
  return { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: runs } } } }] };
}

/**
 * @param {Record<string, unknown>} fields the check run's status and conclusion
 * @param {number} minutes since it started
 * @param {number} now
 */
function oneCheck(fields, minutes, now) {
  return rollup([checkRun("unit", fields, minutes, now)]);
}

/** @param {number} now */
function branchSamples(now) {
  const behind = pull(PullNumber.BEHIND, "Behind its base: a click rebases it",
    { mergeStateStatus: MergeState.BEHIND }, now);
  behind.behind = 3;
  return [
    behind,
    pull(PullNumber.REBASING, "Rebasing, after a click on Behind", { mergeStateStatus: MergeState.BEHIND }, now),
    pull(PullNumber.CHECKING, "Mergeability still being checked",
      { mergeable: Mergeable.UNKNOWN, mergeStateStatus: MergeState.UNKNOWN }, now),
    pull(PullNumber.BLOCKED, "Blocked by a rule of the branch, with every gate fine",
      { mergeStateStatus: MergeState.BLOCKED }, now),
  ];
}

/** @param {number} now */
function reviewSamples(now) {
  return [
    pull(PullNumber.CHANGES, "Changes requested", { reviewDecision: Decision.CHANGES_REQUESTED,
      latestOpinionatedReviews: { nodes: [{ author: { login: "joe" }, state: Verdict.CHANGES_REQUESTED }] } }, now),
    pull(PullNumber.NO_REVIEWER, "Waiting for approval: no reviewer asked yet",
      { reviewDecision: Decision.REVIEW_REQUIRED, latestOpinionatedReviews: { nodes: [] } }, now),
  ];
}

/** @param {number} now */
function quietSamples(now) {
  return [
    pull(PullNumber.READY, "Ready to merge: GitHub checks", {}, now),
    pull(PullNumber.NOTHING_TO_CHECK, "No checks, no review asked, no threads", { reviewDecision: null,
      latestOpinionatedReviews: { nodes: [] }, reviewThreads: { nodes: [] },
      commits: { nodes: [{ commit: { statusCheckRollup: null } }] } }, now),
    pull(PullNumber.DRAFT, "Draft: dimmed until ready", { isDraft: true, reviewDecision: null,
      latestOpinionatedReviews: { nodes: [] } }, now),
    pull(PullNumber.MERGING, "Merging: every gate passed", {}, now),
  ];
}

/** @param {number} now */
function busySamples(now) {
  return [
    pull(PullNumber.EVERYTHING, "Everything at once: conflict, failed checks, changes, open threads", {
      mergeable: Mergeable.CONFLICTING, mergeStateStatus: MergeState.DIRTY, reviewDecision: Decision.CHANGES_REQUESTED,
      latestOpinionatedReviews: { nodes: [{ author: { login: "joe" }, state: Verdict.CHANGES_REQUESTED }] },
      reviewThreads: { nodes: [{ isResolved: false }, { isResolved: true }] },
      commits: oneCheck({ status: "COMPLETED", conclusion: "FAILURE" }, 30, now),
    }, now),
    pull(PullNumber.BEHIND_AND_RUNNING, "Behind, checks running and a reviewer to chase", {
      mergeStateStatus: MergeState.BEHIND, reviewDecision: Decision.REVIEW_REQUIRED,
      latestOpinionatedReviews: { nodes: [] },
      reviewRequests: { nodes: [{ requestedReviewer: { login: "jane", name: "Jane Doe" } }] },
      commits: oneCheck({ status: "IN_PROGRESS", conclusion: null }, 2, now),
    }, now),
  ];
}

/**
 * @param {number} now
 * @return {{ pulls: Pull[], work: Record<string, string>, durations: Record<string, number> }}
 */
export function githubSamples(now) {
  return {
    pulls: [...branchSamples(now), ...reviewSamples(now), ...quietSamples(now), ...busySamples(now)],
    work: { [pullUrl(PullNumber.REBASING)]: Work.REBASING, [pullUrl(PullNumber.MERGING)]: Work.MERGING },
    durations: {},
  };
}
