import { Icon } from "../config.js";
import { timeLeft } from "./durations.js";
import { everyone, fill, listed, plural, short } from "./format.js";
import { siteName } from "./links.js";
import {
  Action, DRAFT_NEEDS_YOU, Decision, GateKind, MergeState, Mergeable, NEEDS_YOU, PRIORITY, SECTIONS, Section, Site,
  State, TONE_STATES, Tone, Verdict, siteOf,
} from "./model.js";
import {
  BranchWords, ChecksWords, Noun, ReviewsWords, SOMEONE, StatusWords, SummaryWords, ThreadsWords,
} from "./words.js";

const LINE_BREAK = "\n";

/**
 * What a card says when no gate blocks it, by its state. A card in any other state is ready
 * @type {Lookup<string>}
 */
const RESTING_LINES = Object.freeze({
  [State.DRAFT]: StatusWords.DRAFT,
  [State.BLOCKED]: StatusWords.BLOCKED,
});

/**
 * @param {Pull} pull
 * @return {Gate}
 */
function branchGate(pull) {
  const kind = GateKind.BRANCH;
  if (pull.mergeable === Mergeable.CONFLICTING || pull.mergeState === MergeState.DIRTY) {
    return { kind, tone: Tone.CONFLICT, icon: Icon.TRIANGLE_ALERT, text: BranchWords.CONFLICT, action: Action.FIX,
      tip: fill(BranchWords.CONFLICT_TIP, { base: pull.base }) };
  }
  if ((pull.behind ?? 0) > 0 || pull.mergeState === MergeState.BEHIND) {
    const values = { base: pull.base, site: siteName(pull), count: String(pull.behind),
      commits: plural(pull.behind ?? 0, Noun.COMMIT) };
    return { kind, tone: Tone.BEHIND, icon: Icon.TRIANGLE_ALERT, action: Action.REBASE,
      text: pull.behind ? fill(BranchWords.BEHIND_COUNT, values) : BranchWords.BEHIND,
      tip: fill(pull.behind ? BranchWords.BEHIND_BY_TIP : BranchWords.BEHIND_TIP, values) };
  }
  if (pull.mergeable === Mergeable.UNKNOWN) {
    return { kind, tone: Tone.UNKNOWN, icon: Icon.CIRCLE_DASHED, text: BranchWords.CHECKING, action: null,
      tip: fill(BranchWords.CHECKING_TIP, { site: siteName(pull) }) };
  }
  return { kind, tone: Tone.OK, icon: Icon.GIT_BRANCH, text: BranchWords.UP_TO_DATE,
    tip: fill(BranchWords.UP_TO_DATE_TIP, { base: pull.base }), action: null };
}

/**
 * The checks gate when some checks failed. A click starts an agent that fixes them
 * @param {Pull} pull
 * @param {Check[]} failed
 * @return {Gate}
 */
function failedGate(pull, failed) {
  const values = { checks: plural(failed.length, Noun.CHECK), names: listed(failed.map((check) => check.name)) };
  const tip = siteOf(pull) === Site.GITLAB ? ChecksWords.FAILED_PIPELINE_TIP
    : fill(failed.length > 1 ? ChecksWords.FAILED_MANY_TIP : ChecksWords.FAILED_ONE_TIP, values);
  return { kind: GateKind.CHECKS, tone: Tone.FAILED, icon: Icon.CIRCLE_X, text: ChecksWords.FAILED, tip,
    action: Action.PIPELINE };
}

/**
 * The checks gate while some checks run, with the time left when past runs give it
 * @param {Pull} pull
 * @param {Check[]} running
 * @param {Record<string, number>} durations
 * @param {number} now
 * @return {Gate}
 */
function runningGate(pull, running, durations, now) {
  const left = timeLeft(pull, durations, now);
  const tip = siteOf(pull) === Site.GITLAB ? ChecksWords.RUNNING_PIPELINE_TIP
    : fill(ChecksWords.RUNNING_TIP, { checks: plural(running.length, Noun.CHECK),
      names: listed(running.map((check) => check.name)) });
  return { kind: GateKind.CHECKS, tone: Tone.RUNNING, icon: Icon.PROGRESS, tip, action: null,
    text: left ? fill(ChecksWords.LEFT, { left: short(left) }) : ChecksWords.RUNNING };
}

/**
 * The checks gate once the checks passed. A GitLab pipeline waiting on a manual job has passed, since the manual job is
 * a choice and not a check
 * @param {Pull} pull
 * @return {Gate}
 */
function passedGate(pull) {
  const { checks } = pull;
  const look = { kind: GateKind.CHECKS, tone: Tone.OK, icon: Icon.PASSED, action: /** @type {string | null} */ (null) };
  if (siteOf(pull) === Site.GITLAB) {
    const tip = checks.some((check) => check.manual) ? ChecksWords.PASSED_MANUAL_TIP : ChecksWords.PASSED_PIPELINE_TIP;
    return { ...look, text: ChecksWords.PASSED, tip };
  }
  return { ...look, text: fill(ChecksWords.PASSED_COUNT, { count: String(checks.length) }),
    tip: fill(ChecksWords.PASSED_TIP, { checks: plural(checks.length, Noun.CHECK) }) };
}

/**
 * @param {Pull} pull
 * @param {Record<string, number>} durations
 * @param {number} now
 * @return {Gate}
 */
function checksGate(pull, durations, now) {
  if (!pull.checks.length) {
    return { kind: GateKind.CHECKS, tone: Tone.NONE, icon: Icon.CIRCLE_CHECK, text: ChecksWords.NONE,
      tip: ChecksWords.NONE_TIP, action: null };
  }
  const failed = pull.checks.filter((check) => check.tone === Tone.FAILED);
  if (failed.length) return failedGate(pull, failed);
  const running = pull.checks.filter((check) => check.tone === Tone.RUNNING);
  if (running.length) return runningGate(pull, running, durations, now);
  return passedGate(pull);
}

/**
 * A reviewer to chase, with the teams asked that they stand for, as in "john (Backend)"
 * @param {Pull} pull
 * @param {string} name
 */
function chasedName(pull, name) {
  const teams = pull.teamsOf?.[name];
  return teams ? fill(ReviewsWords.IN_TEAMS, { person: name, teams: everyone(teams) }) : name;
}

/**
 * The reviews gate while it waits on reviewers. Its tooltip has a line for what is left and from whom, a line for whom
 * to chase and a line for who approved already. The chase line names everyone, since the card's circles show two or
 * three, each person with the teams asked that they stand for. With nobody to chase, it asks for a reviewer unless the
 * rules already name whom the approvals wait on
 * @param {Pull} pull
 * @param {string[]} approved
 * @return {Gate}
 */
function waitingGate(pull, approved) {
  const required = pull.reviewDecision === Decision.REVIEW_REQUIRED ? ReviewsWords.APPROVAL_REQUIRED
    : ReviewsWords.NO_APPROVAL_REQUIRED;
  const approvers = pull.approvers ?? [];
  const left = typeof pull.approvalsLeft === "number"
    ? fill(approvers.length ? ReviewsWords.APPROVALS_LEFT_FROM : ReviewsWords.APPROVALS_LEFT,
      { approvals: plural(pull.approvalsLeft, Noun.APPROVAL), people: everyone(approvers) }) : required;
  const chased = pull.requested.map((name) => chasedName(pull, name));
  const ask = pull.requested.length ? [fill(ReviewsWords.CHASE, { people: everyone(chased) })]
    : approvers.length ? [] : [ReviewsWords.NO_REVIEWER];
  const by = approved.length ? [fill(ReviewsWords.APPROVED_BY, { people: everyone(approved) })] : [];
  const lines = [left, ...ask, ...by];
  return { kind: GateKind.REVIEWS, tone: Tone.WAITING, icon: Icon.USERS, text: ReviewsWords.WAITING,
    tip: lines.join(LINE_BREAK), action: Action.REVIEWERS, people: pull.requested };
}

/**
 * The reviews gate. A click on it opens the reviewers' picker, and its tooltip ends saying so
 * @param {Pull} pull
 * @return {Gate}
 */
function reviewsGate(pull) {
  const gate = reviewsLook(pull);
  return { ...gate, tip: `${gate.tip}${LINE_BREAK}${ReviewsWords.PICK}` };
}

/**
 * @param {Pull} pull
 * @return {Gate}
 */
function reviewsLook(pull) {
  const by = (/** @type {string} */ verdict) => pull.reviews.filter((review) => review.state === verdict)
    .map((review) => review.login);
  const look = { kind: GateKind.REVIEWS, action: Action.REVIEWERS };
  const changes = by(Verdict.CHANGES_REQUESTED);
  if (pull.reviewDecision === Decision.CHANGES_REQUESTED || changes.length) {
    return { ...look, tone: Tone.CHANGES, icon: Icon.FILE_DIFF, text: ReviewsWords.CHANGES,
      tip: fill(ReviewsWords.CHANGES_TIP, { people: listed(changes.length ? changes : [SOMEONE]) }) };
  }
  const approved = by(Verdict.APPROVED);
  if (pull.requested.length || pull.reviewDecision === Decision.REVIEW_REQUIRED) return waitingGate(pull, approved);
  if (pull.reviewDecision === Decision.APPROVED || approved.length) {
    return { ...look, tone: Tone.OK, icon: Icon.USER_CHECK, text: ReviewsWords.APPROVED,
      tip: fill(ReviewsWords.APPROVED_BY, { people: listed(approved.length ? approved : [SOMEONE]) }) };
  }
  return { ...look, tone: Tone.NONE, icon: Icon.USERS, text: ReviewsWords.NONE, tip: ReviewsWords.NONE_TIP };
}

/**
 * @param {Pull} pull
 * @return {Gate}
 */
function threadsGate(pull) {
  const { open, total } = pull.threads;
  if (open > 0) {
    return { kind: GateKind.THREADS, tone: Tone.THREADS, icon: Icon.MESSAGE_SQUARE_MORE,
      text: fill(ThreadsWords.OPEN, { count: String(open) }),
      tip: plural(open, Noun.UNRESOLVED_THREAD), action: null };
  }
  return { kind: GateKind.THREADS, tone: total ? Tone.OK : Tone.NONE, icon: Icon.MESSAGE_SQUARE,
    text: total ? ThreadsWords.RESOLVED : ThreadsWords.NONE,
    tip: total ? fill(ThreadsWords.RESOLVED_TIP, { threads: plural(total, Noun.THREAD) }) : ThreadsWords.NONE_TIP,
    action: null };
}

/**
 * Every state the card has. Each blocking tone among its gates gives one, and a draft has its own. A card with neither
 * is blocked by a rule or ready
 * @param {Pull} pull
 * @param {Set<string>} tones
 */
function cardStates(pull, tones) {
  const states = Object.entries(TONE_STATES).filter(([tone]) => tones.has(tone)).map(([, state]) => state);
  if (pull.draft) states.push(State.DRAFT);
  if (!states.length && pull.mergeState === MergeState.BLOCKED) states.push(State.BLOCKED);
  if (!states.length) states.push(State.READY);
  return states;
}

/**
 * The card's section. A draft is not yours to act on yet, unless its branch conflicts or falls behind. A card that
 * waits on reviewers with nothing for you to fix goes to the reviewers to chase, whatever else still runs
 * @param {Pull} pull
 * @param {string} state
 * @param {Set<string>} tones
 */
function sectionOf(pull, state, tones) {
  if (NEEDS_YOU.includes(state) && (!pull.draft || DRAFT_NEEDS_YOU.includes(state))) return Section.NEEDS;
  if (state === State.READY) return Section.READY;
  return tones.has(Tone.WAITING) && !pull.draft ? Section.APPROVAL : Section.WAITING;
}

/**
 * The pull request's four gates, the state its card shows, its section, and the index of the gate that state lights, or
 * -1 for none
 * @param {Pull} pull
 * @param {Record<string, number>} durations
 * @param {number} now
 * @return {Judged}
 */
export function judge(pull, durations, now) {
  const gates = [branchGate(pull), checksGate(pull, durations, now), reviewsGate(pull), threadsGate(pull)];
  const tones = new Set(gates.map((gate) => gate.tone));
  const states = cardStates(pull, tones);
  const section = sectionOf(pull, /** @type {string} */ (PRIORITY.find((state) => states.includes(state))), tones);
  const state = section === Section.APPROVAL ? State.WAITING
    : /** @type {string} */ (PRIORITY.find((candidate) => states.includes(candidate)));
  const lit = gates.findIndex((gate) => TONE_STATES[gate.tone] === state);
  return { pull, gates, state, section, lit };
}

/**
 * What a card's status says of a review that waits, before its words are filled in: who it waits on, with their faces,
 * else whom the rules name, else that nobody was asked. The legend tells its waiting looks apart by it
 * @param {Pull} pull
 * @param {Gate} gate
 */
export function waitingLine(pull, gate) {
  if (gate.people?.length) return StatusWords.WAITING_ON;
  return pull.approvers?.length ? StatusWords.NEEDS : StatusWords.NO_REVIEWER;
}

/**
 * The few words a card's status says of the gate that blocks it
 * @param {Pull} pull
 * @param {Gate} gate
 */
function gateLine(pull, gate) {
  const values = { base: pull.base, left: gate.text, commits: plural(pull.behind ?? 0, Noun.COMMIT),
    checks: siteOf(pull) === Site.GITLAB ? StatusWords.PIPELINE : StatusWords.CHECKS };
  switch (gate.tone) {
    case Tone.CONFLICT: return fill(StatusWords.CONFLICT, values);
    case Tone.BEHIND: return fill(pull.behind ? StatusWords.BEHIND_BY : StatusWords.BEHIND, values);
    case Tone.FAILED: return fill(StatusWords.FAILED, values);
    case Tone.RUNNING:
      return fill(gate.text === ChecksWords.RUNNING ? StatusWords.RUNNING : StatusWords.RUNNING_LEFT, values);
    case Tone.CHANGES: return StatusWords.CHANGES;
    case Tone.THREADS: return plural(pull.threads.open, Noun.OPEN_THREAD);
    case Tone.WAITING: return fill(waitingLine(pull, gate), { people: listed(pull.approvers ?? []) });
    default: return StatusWords.CHECKING;
  }
}

/**
 * The line a card shows after its four gates, saying what blocks it in a few words or that it is ready. `gate` is the
 * index of the gate the line is about, or -1 for none, and the line takes that gate's click and tooltip. `people` are
 * the reviewers a review waits on
 * @param {Judged} item
 * @return {{ text: string, gate: number, people?: string[] }}
 */
export function status(item) {
  const { pull, gates, state, lit } = item;
  if (lit < 0) return { text: RESTING_LINES[state] ?? StatusWords.READY, gate: -1 };
  const gate = gates[lit];
  const people = gate.tone === Tone.WAITING && gate.people?.length ? { people: gate.people } : {};
  return { text: gateLine(pull, gate), gate: lit, ...people };
}

/**
 * The pull requests by section, the most urgent first in each, then the most recently updated
 * @param {Judged[]} judged
 * @return {{ id: string, label: string, items: Judged[] }[]}
 */
export function sections(judged) {
  const rank = (/** @type {Judged} */ item) => PRIORITY.indexOf(item.state);
  const sorted = [...judged].sort((a, b) => rank(a) - rank(b)
    || Date.parse(b.pull.updatedAt) - Date.parse(a.pull.updatedAt));
  return SECTIONS.map((section) => ({ ...section, items: sorted.filter((item) => item.section === section.id) }))
    .filter((section) => section.items.length);
}

/**
 * The pull requests ready to merge now that were not ready at the last read. There are none at the first read, when
 * `before` is null, so a pull request already ready when Herdr started does not count as new
 * @param {string[] | null} before the urls ready at the last read
 * @param {string[]} now the urls ready now
 */
export function turnedReady(before, now) {
  if (!before) return [];
  const known = new Set(before);
  return now.filter((url) => !known.has(url));
}

/**
 * What the top-bar button shows. It counts the pull requests that need you, with the most urgent state among them, and
 * those ready to merge. Its tooltip has a heading, then each section that has any with its count
 * @param {Judged[]} judged
 */
export function summary(judged) {
  const count = (/** @type {string} */ section) => judged.filter((item) => item.section === section).length;
  const needs = judged.filter((item) => item.section === Section.NEEDS);
  const ready = count(Section.READY);
  const approval = count(Section.APPROVAL);
  const top = needs.map((item) => item.state).sort((a, b) => PRIORITY.indexOf(a) - PRIORITY.indexOf(b))[0] ?? null;
  const rows = SECTIONS.map(({ id, label }) => ({ label, count: count(id) })).filter((row) => row.count > 0);
  return { needs: needs.length, ready, approval, waiting: judged.length - needs.length - ready - approval, top, rows,
    tip: rows.length ? SummaryWords.HEADING : SummaryWords.NOTHING_ASSIGNED };
}
