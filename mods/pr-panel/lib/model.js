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

/** @type {Lookup<string>} */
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
 * Most urgent first
 * @type {readonly string[]}
 */
export const PRIORITY = Object.freeze([State.CONFLICT, State.BEHIND, State.FAILED, State.CHANGES, State.THREADS,
  State.RUNNING, State.WAITING, State.BLOCKED, State.UNKNOWN, State.DRAFT, State.READY]);

/** @type {readonly string[]} */
export const NEEDS_YOU = Object.freeze([State.CONFLICT, State.BEHIND, State.FAILED, State.CHANGES, State.THREADS]);

/** @type {readonly string[]} */
export const DRAFT_NEEDS_YOU = Object.freeze([State.CONFLICT, State.BEHIND]);

export const Section = Object.freeze({ NEEDS: "needs", READY: "ready", APPROVAL: "approval", WAITING: "waiting" });

export const SECTIONS = Object.freeze([
  Object.freeze({ id: Section.NEEDS, label: "Needs you" }),
  Object.freeze({ id: Section.READY, label: "Ready to merge" }),
  Object.freeze({ id: Section.APPROVAL, label: "Waiting for approval" }),
  Object.freeze({ id: Section.WAITING, label: "In progress" }),
]);

export const Site = Object.freeze({ GITHUB: "github", GITLAB: "gitlab" });

export const GateKind = Object.freeze({ BRANCH: "branch", CHECKS: "checks", REVIEWS: "reviews", THREADS: "threads" });

export const Action = Object.freeze({ REBASE: "rebase", FIX: "fix", PIPELINE: "pipeline", REVIEWERS: "reviewers" });

export const Work = Object.freeze({
  REBASING: "rebasing", CONFLICT_AGENT: "starting", PIPELINE_AGENT: "pipeline", MERGING: "merging",
  REVIEWERS: "reviewers",
});

/** @type {Lookup<string>} */
export const WORK_GATES = Object.freeze({
  [Work.REBASING]: GateKind.BRANCH,
  [Work.CONFLICT_AGENT]: GateKind.BRANCH,
  [Work.PIPELINE_AGENT]: GateKind.CHECKS,
  [Work.MERGING]: GateKind.BRANCH,
  [Work.REVIEWERS]: GateKind.REVIEWS,
});

export const Mergeable = Object.freeze({ MERGEABLE: "MERGEABLE", CONFLICTING: "CONFLICTING", UNKNOWN: "UNKNOWN" });

export const MergeState = Object.freeze({
  CLEAN: "CLEAN", DIRTY: "DIRTY", BEHIND: "BEHIND", BLOCKED: "BLOCKED", UNKNOWN: "UNKNOWN",
});

export const Decision = Object.freeze({
  APPROVED: "APPROVED", CHANGES_REQUESTED: "CHANGES_REQUESTED", REVIEW_REQUIRED: "REVIEW_REQUIRED",
});

export const Verdict = Object.freeze({ APPROVED: "APPROVED", CHANGES_REQUESTED: "CHANGES_REQUESTED" });

/**
 * A pull request stored before the panel read GitLab has no site and is GitHub's
 * @param {Pull} pull
 */
export function siteOf(pull) {
  return pull.site ?? Site.GITHUB;
}
