/** The nouns a text counts, in the singular, for `plural` */
export const Noun = Object.freeze({
  APPROVAL: "approval",
  CHECK: "check",
  COMMIT: "commit",
  OPEN_THREAD: "open thread",
  THREAD: "thread",
  UNRESOLVED_THREAD: "unresolved thread",
});

/** Whom a review was asked of, when the site does not say */
export const SOMEONE = "a reviewer";

/** The branch gate's square and tooltip. Each `{name}` in these texts is filled in with `fill` from lib/format.js */
export const BranchWords = Object.freeze({
  CONFLICT: "Conflict",
  CONFLICT_TIP: "Conflicts with {base}\nClick to start an agent that rebases and resolves them",
  BEHIND: "Behind",
  BEHIND_COUNT: "Behind {count}",
  BEHIND_TIP: "Behind {base}\nClick to rebase it on {site}",
  BEHIND_BY_TIP: "Behind {base} by {commits}\nClick to rebase it on {site}",
  CHECKING: "Checking",
  CHECKING_TIP: "{site} is still checking whether it merges cleanly",
  UP_TO_DATE: "Up to date",
  UP_TO_DATE_TIP: "Up to date with {base}",
});

/** The checks gate's square and tooltip. GitHub has checks, and GitLab a pipeline */
export const ChecksWords = Object.freeze({
  FAILED: "Failed",
  FAILED_PIPELINE_TIP: "The pipeline failed\nClick to start an agent that fixes it",
  FAILED_ONE_TIP: "{checks} failed: {names}\nClick to start an agent that fixes it",
  FAILED_MANY_TIP: "{checks} failed: {names}\nClick to start an agent that fixes them",
  RUNNING: "Running",
  LEFT: "{left} left",
  RUNNING_PIPELINE_TIP: "The pipeline runs",
  RUNNING_TIP: "{checks} running: {names}",
  PASSED: "Passed",
  PASSED_COUNT: "{count}/{count}",
  PASSED_PIPELINE_TIP: "The pipeline passed",
  PASSED_MANUAL_TIP: "The pipeline passed\nA manual job is left to run when you choose",
  PASSED_TIP: "{checks} passed",
  NONE: "No checks",
  NONE_TIP: "No checks ran",
});

/** The reviews gate's square and tooltip */
export const ReviewsWords = Object.freeze({
  CHANGES: "Changes",
  CHANGES_TIP: "Changes requested by {people}",
  WAITING: "Waiting",
  APPROVALS_LEFT: "{approvals} left",
  APPROVALS_LEFT_FROM: "{approvals} left from {people}",
  APPROVAL_REQUIRED: "Approval required",
  NO_APPROVAL_REQUIRED: "No approval required",
  CHASE: "Chase {people} for a review",
  IN_TEAMS: "{person} ({teams})",
  NO_REVIEWER: "No reviewer yet: ask for a review",
  APPROVED: "Approved",
  APPROVED_BY: "Approved by {people}",
  NONE: "No review",
  NONE_TIP: "No review asked or required",
});

/** The threads gate's square and tooltip */
export const ThreadsWords = Object.freeze({
  OPEN: "{count} open",
  OPEN_TIP: "{threads}\nClick to open the first",
  RESOLVED: "Resolved",
  RESOLVED_TIP: "All {threads} resolved",
  NONE: "None",
  NONE_TIP: "No review threads",
});

/** The few words a card's status says of the gate that blocks it, or of a card no gate blocks */
export const StatusWords = Object.freeze({
  CHECKS: "Checks",
  PIPELINE: "Pipeline",
  CONFLICT: "Conflicts with {base}",
  BEHIND: "Behind {base}",
  BEHIND_BY: "{commits} behind {base}",
  FAILED: "{checks} failed",
  RUNNING: "{checks} running",
  RUNNING_LEFT: "{checks} running, {left}",
  CHANGES: "Changes requested",
  WAITING_ON: "Waiting on",
  NO_REVIEWER: "No reviewer yet",
  NEEDS: "Needs {people}",
  CHECKING: "Checking if it merges",
  DRAFT: "Draft",
  BLOCKED: "Blocked by a rule of the branch",
  READY: "Ready to merge",
});

/** The top-bar button's tooltip */
export const SummaryWords = Object.freeze({
  HEADING: "Pull/Merge requests:",
  NOTHING_ASSIGNED: "No open pull/merge request assigned to you",
});
