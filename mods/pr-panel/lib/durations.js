import { isFresh } from "./cache.js";
import { Tone } from "./model.js";

export const LEARNED_RUNS = 5;

/**
 * Null when no value is positive
 * @param {number[]} values
 */
export function median(values) {
  const sorted = values.filter((value) => value > 0).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
}

/** @param {Pull} pull */
function runningRuns(pull) {
  return pull.checks.filter((check) => check.tone === Tone.RUNNING && check.run && check.workflow && check.startedAt);
}

/**
 * In ms. Null when a running workflow has no passed run to learn from, or when every run is late
 * @param {Pull} pull
 * @param {Record<string, number>} durations the median length of each workflow's passed runs in ms, by workflow id
 * @param {number} now
 */
export function timeLeft(pull, durations, now) {
  /** @type {Map<number | string, { started: number, workflow: number | string }>} each run's start and workflow */
  const runs = new Map();
  for (const check of runningRuns(pull)) {
    const started = Date.parse(check.startedAt);
    const known = runs.get(check.run);
    runs.set(check.run, { started: Math.min(known?.started ?? Infinity, started), workflow: check.workflow });
  }
  let longest = -Infinity;
  for (const { started, workflow } of runs.values()) {
    const need = durations[String(workflow)];
    if (!(need > 0)) return null;
    longest = Math.max(longest, need - (now - started));
  }
  return longest > 0 ? longest : null;
}

/**
 * @param {Pull[]} pulls
 * @param {Record<string, { ms: number, at: number }>} known
 * @param {number} now
 * @param {number} ttl how long a learned length is trusted, in ms
 * @return {Map<string, string>}
 */
export function workflowsToLearn(pulls, known, now, ttl) {
  const wanted = new Map();
  for (const pull of pulls) {
    for (const check of pull.checks) {
      if (check.tone !== Tone.RUNNING || !check.workflow) continue;
      const id = String(check.workflow);
      if (isFresh(known[id], now, ttl)) continue;
      wanted.set(id, pull.nameWithOwner);
    }
  }
  return wanted;
}
