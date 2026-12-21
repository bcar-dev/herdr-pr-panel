/** A gate's tone. `ok` and `none` are at rest, and every other tone blocks the card and can light its gate */
export const Tone = Object.freeze({
  OK: "ok",
  NONE: "none",
  CONFLICT: "conflict",
  BEHIND: "behind",
  FAILED: "failed",
  RUNNING: "running",
  CHANGES: "changes",
  WAITING: "waiting",
  THREADS: "threads",
  UNKNOWN: "unknown",
});

/** A card's state. It is what blocks the card, or that the card is ready, a draft or blocked by a rule of its branch */
export const State = Object.freeze({
  CONFLICT: "conflict",
  BEHIND: "behind",
  FAILED: "failed",
  CHANGES: "changes",
  THREADS: "threads",
  RUNNING: "running",
  WAITING: "waiting",
  BLOCKED: "blocked",
  UNKNOWN: "unknown",
  DRAFT: "draft",
  READY: "ready",
});

/**
 * The state each blocking tone gives its card
 * @type {Lookup<string>}
 */
export const TONE_STATES = Object.freeze({
  [Tone.CONFLICT]: State.CONFLICT,
  [Tone.BEHIND]: State.BEHIND,
  [Tone.FAILED]: State.FAILED,
  [Tone.CHANGES]: State.CHANGES,
  [Tone.THREADS]: State.THREADS,
  [Tone.RUNNING]: State.RUNNING,
  [Tone.WAITING]: State.WAITING,
  [Tone.UNKNOWN]: State.UNKNOWN,
});

/**
 * The states, most urgent first. Of the states a card has, it shows the first
 * @type {readonly string[]}
 */
export const PRIORITY = Object.freeze([State.CONFLICT, State.BEHIND, State.FAILED, State.CHANGES, State.THREADS,
  State.RUNNING, State.WAITING, State.BLOCKED, State.UNKNOWN, State.DRAFT, State.READY]);

/**
 * The states that are yours to act on
 * @type {readonly string[]}
 */
export const NEEDS_YOU = Object.freeze([State.CONFLICT, State.BEHIND, State.FAILED, State.CHANGES, State.THREADS]);

/**
 * The states a draft still needs you for, since its branch is yours to keep mergeable
 * @type {readonly string[]}
 */
export const DRAFT_NEEDS_YOU = Object.freeze([State.CONFLICT, State.BEHIND]);

export const Section = Object.freeze({ NEEDS: "needs", READY: "ready", APPROVAL: "approval", WAITING: "waiting" });

/** The panel's sections, in order. Waiting for approval holds the reviews you have to chase */
export const SECTIONS = Object.freeze([
  Object.freeze({ id: Section.NEEDS, label: "Needs you" }),
  Object.freeze({ id: Section.READY, label: "Ready to merge" }),
  Object.freeze({ id: Section.APPROVAL, label: "Waiting for approval" }),
  Object.freeze({ id: Section.WAITING, label: "In progress" }),
]);

/** Where a pull request lives */
export const Site = Object.freeze({ GITHUB: "github", GITLAB: "gitlab" });

/** A card's four gates, in their columns' order */
export const GateKind = Object.freeze({ BRANCH: "branch", CHECKS: "checks", REVIEWS: "reviews", THREADS: "threads" });

/**
 * What a click on a gate does. It rebases the branch, hands a conflict or a failed pipeline to an agent, or opens the
 * reviewers' picker. A gate with none does nothing on a click
 */
export const Action = Object.freeze({ REBASE: "rebase", FIX: "fix", PIPELINE: "pipeline", REVIEWERS: "reviewers" });

/** Work the panel has under way on a pull request, which its card shows until it ends */
export const Work = Object.freeze({
  REBASING: "rebasing", CONFLICT_AGENT: "starting", PIPELINE_AGENT: "pipeline", MERGING: "merging",
  REVIEWERS: "reviewers",
});

/**
 * The gate each piece of work shows on
 * @type {Lookup<string>}
 */
export const WORK_GATES = Object.freeze({
  [Work.REBASING]: GateKind.BRANCH,
  [Work.CONFLICT_AGENT]: GateKind.BRANCH,
  [Work.PIPELINE_AGENT]: GateKind.CHECKS,
  [Work.MERGING]: GateKind.BRANCH,
  [Work.REVIEWERS]: GateKind.REVIEWS,
});

/** Whether the branch merges into its base */
export const Mergeable = Object.freeze({ MERGEABLE: "MERGEABLE", CONFLICTING: "CONFLICTING", UNKNOWN: "UNKNOWN" });

/** How the branch stands against its base and its rules */
export const MergeState = Object.freeze({
  CLEAN: "CLEAN", DIRTY: "DIRTY", BEHIND: "BEHIND", BLOCKED: "BLOCKED", UNKNOWN: "UNKNOWN",
});

/** What the reviews add up to */
export const Decision = Object.freeze({
  APPROVED: "APPROVED", CHANGES_REQUESTED: "CHANGES_REQUESTED", REVIEW_REQUIRED: "REVIEW_REQUIRED",
});

/** One reviewer's verdict */
export const Verdict = Object.freeze({ APPROVED: "APPROVED", CHANGES_REQUESTED: "CHANGES_REQUESTED" });

/**
 * The site a pull request lives on. A pull request stored before the panel read GitLab has no site and is GitHub's
 * @param {Pull} pull
 */
export function siteOf(pull) {
  return pull.site ?? Site.GITHUB;
}
