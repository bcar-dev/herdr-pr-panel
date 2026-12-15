import { layout, setShared, shared, window } from "herdr";
import { FAST_REFRESH_MS, GH_TIMEOUT_MS, REFRESH_MS, SLOT, TICK_MS } from "./config.js";
import { judge, turnedReady } from "./lib/gates.js";
import { Site, State, Tone } from "./lib/model.js";
import { findNode, parseSettings } from "./lib/settings.js";
import { NO_TEAMS, learnDurations, readGithub, readGitlab, settle } from "./sources.js";

/**
 * The keys of what the button and the panel share in Herdr's shared state. Whichever copy is running keeps it up to
 * date, and a new copy, such as the panel shown for the first time, draws it at once
 */
const Key = Object.freeze({
  /** The pull requests last read, when they were read, and the logins they were read with */
  DATA: "pr-panel/data",
  /** Each workflow's median length and when it was learned, by workflow id */
  DURATIONS: "pr-panel/durations",
  /** The members of the GitHub teams asked beside a person, by "org/slug", and when they were read together */
  TEAMS: "pr-panel/teams",
  /** The work under way on each pull request, by url: what it is, and when the copy doing it last renewed its mark */
  WORK: "pr-panel/busy",
  /** When a copy started reading, so the other does not read at the same time */
  FETCHING: "pr-panel/fetching",
  /** The urls ready to merge at the last read */
  READY: "pr-panel/ready",
  /** Until when the button glows */
  GLOW_UNTIL: "pr-panel/glow-until",
});

/** A read older than this ended with the copy that started it, so another copy may read */
const FETCH_STALE_MS = 2 * GH_TIMEOUT_MS;
/**
 * A work mark not renewed for this long lost the copy doing the work, as when Herdr quit during a rebase. Herdr keeps
 * the shared state across restarts, so without this the card would show the work for good
 */
const WORK_STALE_MS = 3 * TICK_MS;

/**
 * The work this copy has under way, one of Work, by url. Each tick renews these marks in the shared state
 * @type {Map<string, string>}
 */
const ownWork = new Map();
const SECOND_MS = 1000;
const ERROR_SEPARATOR = ". ";

/** @return {StoreData | null} */
export function data() {
  return /** @type {StoreData | null} */ (shared(Key.DATA) ?? null);
}

/** @return {Record<string, { ms: number, at: number }>} */
function lengthCache() {
  return /** @type {Record<string, { ms: number, at: number }>} */ (shared(Key.DURATIONS) ?? {});
}

/** @return {TeamCache} the teams read lately, or none when nothing is stored in this shape */
function teamCache() {
  const stored = /** @type {Partial<TeamCache> | null} */ (shared(Key.TEAMS));
  return stored?.members && typeof stored.at === "number" ? /** @type {TeamCache} */ (stored) : NO_TEAMS;
}

/** @return {Record<string, number>} the median length of each workflow's last passed runs in ms, by workflow id */
export function durations() {
  return Object.fromEntries(Object.entries(lengthCache()).map(([id, entry]) => [id, entry.ms]));
}

/**
 * The work marks that the copies doing the work still renew, by url. A mark stored without its time, by an older
 * version of the mod, counts as ended
 * @return {Record<string, WorkMark>}
 */
function liveMarks() {
  const stored = /** @type {Record<string, unknown>} */ (shared(Key.WORK) ?? {});
  const now = Date.now();
  return /** @type {Record<string, WorkMark>} */ (Object.fromEntries(Object.entries(stored)
    .filter(([, mark]) => now - Number(Object(mark).at) < WORK_STALE_MS)));
}

/** @return {Record<string, string>} the work under way on each pull request, one of Work, by url */
export function work() {
  return Object.fromEntries(Object.entries(liveMarks()).map(([url, mark]) => [url, mark.what]));
}

/**
 * @param {string} url
 * @param {string | null} what one of Work, or null when it is done
 */
export function setWork(url, what) {
  if (what) ownWork.set(url, what);
  else ownWork.delete(url);
  const marks = liveMarks();
  if (what) marks[url] = { what, at: Date.now() };
  else delete marks[url];
  setShared(Key.WORK, marks);
}

/** Renews the marks of the work this copy has under way, so the other copy keeps showing it. Each tick calls it */
export function renewWork() {
  if (!ownWork.size) return;
  const marks = liveMarks();
  const at = Date.now();
  for (const [url, what] of ownWork) {
    marks[url] = { what, at };
  }
  setShared(Key.WORK, marks);
}

/** The time in ms until which the button glows, after a pull request turned ready to merge */
export function glowUntil() {
  return Number(shared(Key.GLOW_UNTIL) ?? 0);
}

export function isFetching() {
  return Date.now() - Number(shared(Key.FETCHING) ?? 0) < FETCH_STALE_MS;
}

/**
 * The settings, from the panel block's props, so the button and the panel read the same ones
 * @return {Settings}
 */
export function readSettings() {
  const node = findNode(/** @type {LayoutNode} */ (layout()), SLOT);
  return parseSettings(/** @type {Record<string, unknown>} */ (node?.content?.props ?? {}));
}

/**
 * How long the list stays fresh. It is shorter while a check runs or work is under way
 * @param {StoreData} current
 */
function freshFor(current) {
  const running = current.pulls.some((pull) => pull.checks.some((check) => check.tone === Tone.RUNNING));
  return running || Object.keys(work()).length ? FAST_REFRESH_MS : REFRESH_MS;
}

/** Whether the list is old enough to read again */
export function isDue() {
  const current = data();
  return !current || Date.now() - current.fetchedAt >= freshFor(current);
}

/**
 * Stores which pull requests are ready to merge, and starts the button's glow when one has just turned ready
 * @param {Pull[]} pulls
 * @param {number} seconds how long it glows
 */
function noteReady(pulls, seconds) {
  const now = Date.now();
  const ready = pulls.map((pull) => judge(pull, durations(), now)).filter((item) => item.state === State.READY)
    .map((item) => item.pull.url);
  const before = shared(Key.READY);
  setShared(Key.READY, ready);
  if (seconds > 0 && turnedReady(Array.isArray(before) ? before : null, ready).length) {
    setShared(Key.GLOW_UNTIL, now + seconds * SECOND_MS);
  }
}

/**
 * Reads both sites. A site whose tool is not installed is left out, and so is a site turned off. A site that fails
 * keeps its last list
 * @param {Settings} settings
 * @param {StoreData | null} previous
 */
function readSites(settings, previous) {
  const off = Promise.resolve({ pulls: [], login: null, error: null, missing: true });
  return Promise.all([
    settle(readGithub(settings, teamCache()), Site.GITHUB, previous),
    settings.gitlab ? settle(readGitlab(settings), Site.GITLAB, previous) : off,
  ]);
}

/**
 * The error the panel shows, joining each site's failure. When no site's tool is installed, it is GitHub's, which says
 * how to install gh
 * @param {import("./sources.js").SiteReading[]} sites GitHub's reading first
 */
function errorOf(sites) {
  const errors = sites.filter((site) => site.error && !site.missing).map((site) => /** @type {string} */ (site.error));
  if (sites.every((site) => site.missing)) errors.push(/** @type {string} */ (sites[0].error));
  return errors.length ? errors.join(ERROR_SEPARATOR) : null;
}

/**
 * Reads the pull requests and merge requests again. It skips the read while another copy is reading. Without
 * `force`, it also skips it when the list is fresh or Herdr's window is hidden
 * @param {boolean} [force]
 */
export async function refresh(force = false) {
  if (isFetching()) return;
  if (!force && (!isDue() || window()?.visible === false)) return;
  setShared(Key.FETCHING, Date.now());
  const previous = data();
  try {
    const settings = readSettings();
    const [github, gitlab] = await readSites(settings, previous);
    const pulls = [...github.pulls, ...gitlab.pulls];
    setShared(Key.DURATIONS, await learnDurations(pulls, lengthCache(), settings));
    if (github.teams) setShared(Key.TEAMS, github.teams);
    const error = errorOf([github, gitlab]);
    setShared(Key.DATA, { fetchedAt: Date.now(), login: github.login ?? previous?.login ?? null,
      gitlabLogin: gitlab.login ?? previous?.gitlabLogin ?? null, pulls, error,
      failedOnce: Boolean(error && !previous) });
    noteReady(pulls, settings.readyGlowSeconds);
  } finally {
    setShared(Key.FETCHING, 0);
  }
}
