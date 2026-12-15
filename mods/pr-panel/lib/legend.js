import { judge, waitingLine } from "./gates.js";
import { GateKind, State, Tone, Work } from "./model.js";
import { samples } from "./samples.js";
import { StatusWords } from "./words.js";

/**
 * Each gate's looks in the legend, in order. A look has a tone, the work under way on the branch in `work`, and for a
 * review that waits what the card's status says in `line`, before its words are filled in. The legend draws each look
 * from a sample card that has it, with the cards' own drawing
 * @type {{ label: string, kind: string, looks: Look[] }[]}
 */
export const LEGEND = [
  { label: "Branch", kind: GateKind.BRANCH, looks: [
    { tone: Tone.OK, name: "Up to date" },
    { tone: Tone.CONFLICT, name: "Conflict" },
    { tone: Tone.BEHIND, name: "Behind" },
    { tone: Tone.UNKNOWN, name: "Checking" },
    { tone: Tone.CONFLICT, work: Work.CONFLICT_AGENT, name: "Agent starting" },
    { tone: Tone.BEHIND, work: Work.REBASING, name: "Rebasing" },
    { tone: Tone.OK, work: Work.MERGING, name: "Merging" },
  ] },
  { label: "Checks", kind: GateKind.CHECKS, looks: [
    { tone: Tone.NONE, name: "No checks" },
    { tone: Tone.OK, name: "Passed" },
    { tone: Tone.RUNNING, name: "Running" },
    { tone: Tone.FAILED, name: "Failed" },
  ] },
  { label: "Reviews", kind: GateKind.REVIEWS, looks: [
    { tone: Tone.NONE, name: "None asked" },
    { tone: Tone.OK, name: "Approved" },
    { tone: Tone.WAITING, line: StatusWords.WAITING_ON, name: "Waiting" },
    { tone: Tone.WAITING, line: StatusWords.NEEDS, name: "Needs a group" },
    { tone: Tone.WAITING, line: StatusWords.NO_REVIEWER, name: "No reviewer" },
    { tone: Tone.CHANGES, name: "Changes" },
  ] },
  { label: "Threads", kind: GateKind.THREADS, looks: [
    { tone: Tone.NONE, name: "None" },
    { tone: Tone.OK, name: "Resolved" },
    { tone: Tone.THREADS, name: "Open" },
  ] },
];

/** The states that no gate gives. The legend shows a whole card's line for each */
export const LEGEND_STATES = Object.freeze([State.READY, State.DRAFT, State.BLOCKED]);

/**
 * The sample cards the legend is drawn from, judged, and the work under way on some of them
 * @param {number} now
 */
export function legendCards(now) {
  const sample = samples(now);
  return { judged: sample.pulls.map((pull) => judge(pull, sample.durations, now)), work: sample.work };
}

/**
 * The first card with a look, and the index of its gate, preferring one where that gate blocks the card
 * @param {Judged[]} judged
 * @param {Record<string, string>} work the work under way on each pull request, by url
 * @param {string} kind
 * @param {Look} look
 * @return {{ item: Judged, index: number } | null}
 */
export function findLook(judged, work, kind, look) {
  const matches = judged.flatMap((item) => {
    const index = item.gates.findIndex((gate) => gate.kind === kind);
    const gate = item.gates[index];
    const same = gate?.tone === look.tone && work[item.pull.url] === look.work
      && (look.line === undefined || waitingLine(item.pull, gate) === look.line);
    return same ? [{ item, index }] : [];
  });
  return matches.find((match) => match.item.lit === match.index) ?? matches[0] ?? null;
}

/**
 * The first card in a state that no gate blocks
 * @param {Judged[]} judged
 * @param {string} state
 */
export function findState(judged, state) {
  return judged.find((item) => item.state === state && item.lit < 0) ?? null;
}
