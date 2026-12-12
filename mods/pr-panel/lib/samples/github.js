import { readPull } from "../github.js";
import { Decision, MergeState, Mergeable, Verdict, Work } from "../model.js";
import { OWNER, ago } from "./common.js";

/** The made-up repository of every GitHub sample */
const REPO = "storefront";

/**
 * The made-up number of each GitHub sample pull request, named for the look it gives the legend. The legend never shows
 * it: it only makes the sample's url, which tells the work under way on one sample from another, so each must be unique
 */
const PullNumber = Object.freeze({
  /** Behind its base by three commits, so a click on its branch square rebases it */
  BEHIND: 201,
  /** Behind too, while the rebase a click started runs */
  REBASING: 202,
  /** A reviewer asked for changes */
  CHANGES: 203,
  /** Clean, approved and its checks passed: ready to merge */
  READY: 204,
  /** Needs an approval, with nobody asked to review */
  NO_REVIEWER: 205,
  /** GitHub has not yet worked out whether it merges cleanly */
  CHECKING: 206,
  /** No check ran, no review is required and nobody opened a thread */
  NOTHING_TO_CHECK: 207,
  /** A draft, so its card is dimmed */
  DRAFT: 208,
  /** A conflict, failed checks, changes requested and an open thread at once: the conflict fills its square */
  EVERYTHING: 209,
  /** Behind, with its checks running and a reviewer to chase */
  BEHIND_AND_RUNNING: 210,
  /** Every gate passes, but a rule of its branch still blocks the merge */
  BLOCKED: 211,
  /** Every gate passed, and the panel is merging it */
  MERGING: 212,
});

/**
 * A sample pull request's page
 * @param {number} number
 */
function pullUrl(number) {
  return `https://github.com/${OWNER}/${REPO}/pull/${number}`;
}

/**
 * A GitHub pull request as the search answers it, clean, passed and approved unless overridden
 * @param {number} number
 * @param {string} title
 * @param {Record<string, unknown>} overrides
 * @param {number} now
 */
function pull(number, title, overrides, now) {
  return readPull({
    number, title, url: pullUrl(number), isDraft: false,
    createdAt: ago(now, 3 * 60), updatedAt: ago(now, 20),
    repository: { name: REPO, nameWithOwner: `${OWNER}/${REPO}`, owner: { login: OWNER } },
    headRepository: { nameWithOwner: `${OWNER}/${REPO}` }, baseRefName: "dev", headRefName: `feature-${number}`,
    mergeable: Mergeable.MERGEABLE, mergeStateStatus: MergeState.CLEAN, reviewDecision: Decision.APPROVED,
    reviewRequests: { nodes: [] },
    latestOpinionatedReviews: { nodes: [{ author: { login: "ana" }, state: Verdict.APPROVED }] },
    reviewThreads: { nodes: [{ isResolved: true }] },
    commits: rollup("SUCCESS", ["unit", "lint"].map((name) => checkRun(name, { status: "COMPLETED",
      conclusion: "SUCCESS", detailsUrl: `https://github.com/${OWNER}/${REPO}/actions` }, 30, now))),
    ...overrides,
  });
}

/**
 * A GitHub check run, as the search answers it
 * @param {string} name
 * @param {Record<string, unknown>} fields its status, its conclusion and its page
 * @param {number} minutes since it started
 * @param {number} now
 * @return {Record<string, unknown>}
 */
function checkRun(name, fields, minutes, now) {
  return { __typename: "CheckRun", name, startedAt: ago(now, minutes), detailsUrl: null, checkSuite: null, ...fields };
}

/**
 * A pull request's last commit and its checks, as the search answers them
 * @param {string} state the checks' rollup state
 * @param {Record<string, unknown>[]} runs
 */
function rollup(state, runs) {
  return { nodes: [{ commit: { statusCheckRollup: { state, contexts: { nodes: runs } } } }] };
}

/**
 * A pull request's last commit with its one check, named unit
 * @param {string} state the checks' rollup state
 * @param {Record<string, unknown>} fields the check run's status and conclusion
 * @param {number} minutes since it started
 * @param {number} now
 */
function oneCheck(state, fields, minutes, now) {
  return rollup(state, [checkRun("unit", fields, minutes, now)]);
}

/**
 * The samples whose branch gate shows: behind, being rebased, still checked, and blocked by a rule
 * @param {number} now
 */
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

/**
 * The samples whose reviews gate shows: changes requested, and an approval needed with nobody asked
 * @param {number} now
 */
function reviewSamples(now) {
  return [
    pull(PullNumber.CHANGES, "Changes requested", { reviewDecision: Decision.CHANGES_REQUESTED,
      latestOpinionatedReviews: { nodes: [{ author: { login: "ana" }, state: Verdict.CHANGES_REQUESTED }] } }, now),
    pull(PullNumber.NO_REVIEWER, "Waiting for approval: no reviewer asked yet",
      { reviewDecision: Decision.REVIEW_REQUIRED, latestOpinionatedReviews: { nodes: [] } }, now),
  ];
}

/**
 * The samples where nothing blocks the card: ready to merge, nothing to check, and a draft
 * @param {number} now
 */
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

/**
 * The samples with several gates showing at once, where the most urgent fills its square and gives the status
 * @param {number} now
 */
function busySamples(now) {
  return [
    pull(PullNumber.EVERYTHING, "Everything at once: conflict, failed checks, changes, open threads", {
      mergeable: Mergeable.CONFLICTING, mergeStateStatus: MergeState.DIRTY, reviewDecision: Decision.CHANGES_REQUESTED,
      latestOpinionatedReviews: { nodes: [{ author: { login: "ana" }, state: Verdict.CHANGES_REQUESTED }] },
      reviewThreads: { nodes: [{ isResolved: false }, { isResolved: true }] },
      commits: oneCheck("FAILURE", { status: "COMPLETED", conclusion: "FAILURE" }, 30, now),
    }, now),
    pull(PullNumber.BEHIND_AND_RUNNING, "Behind, checks running and a reviewer to chase", {
      mergeStateStatus: MergeState.BEHIND, reviewDecision: Decision.REVIEW_REQUIRED,
      latestOpinionatedReviews: { nodes: [] },
      reviewRequests: { nodes: [{ requestedReviewer: { login: "lea", name: "Lea Martin" } }] },
      commits: oneCheck("PENDING", { status: "IN_PROGRESS", conclusion: null }, 2, now),
    }, now),
  ];
}

/**
 * The GitHub samples, and the rebase under way on one of them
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
