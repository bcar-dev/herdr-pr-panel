import { layout, setShared, shared, window } from "herdr";
import { FAST_REFRESH_MS, GH_TIMEOUT_MS, REFRESH_MS, SLOT, TICK_MS } from "./config.js";
import { judge, turnedReady } from "./lib/gates.js";
import { Site, State, Tone } from "./lib/model.js";
import { findNode, parseSettings } from "./lib/settings.js";
import { NO_TEAMS, learnDurations, readGithub, readGitlab, settle } from "./sources.js";

/** The button and the panel are two copies of the mod, which share these through Herdr's shared state */
const Key = Object.freeze({
  DATA: "pr-panel/data",
  DURATIONS: "pr-panel/durations",
  TEAMS: "pr-panel/teams",
  WORK: "pr-panel/busy",
  FETCHING: "pr-panel/fetching",
  READY: "pr-panel/ready",
  GLOW_UNTIL: "pr-panel/glow-until",
});

/** A read older than this ended with the copy that started it, so another copy may read */
const FETCH_STALE_MS = 2 * GH_TIMEOUT_MS;
/**
 * A work mark not renewed for this long lost the copy doing the work, as when Herdr quit during a rebase. Herdr keeps
 * the shared state across restarts, so without this the card would show the work for good
 */
const WORK_STALE_MS = 3 * TICK_MS;

/** @type {Map<string, string>} */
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
 * A mark stored without its time, by an older version of the mod, counts as ended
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

export function renewWork() {
  if (!ownWork.size) return;
  const marks = liveMarks();
  const at = Date.now();
  for (const [url, what] of ownWork) {
    marks[url] = { what, at };
  }
  setShared(Key.WORK, marks);
}

export function glowUntil() {
  return Number(shared(Key.GLOW_UNTIL) ?? 0);
}

export function isFetching() {
  return Date.now() - Number(shared(Key.FETCHING) ?? 0) < FETCH_STALE_MS;
}

/** @return {Settings} */
export function readSettings() {
  const node = findNode(layout(), SLOT);
  return parseSettings(node?.content?.props ?? {});
}

/** @param {StoreData} current */
function freshFor(current) {
  const running = current.pulls.some((pull) => pull.checks.some((check) => check.tone === Tone.RUNNING));
  return running || Object.keys(work()).length ? FAST_REFRESH_MS : REFRESH_MS;
}

export function isDue() {
  const current = data();
  return !current || Date.now() - current.fetchedAt >= freshFor(current);
}

/**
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
 * When no site's tool is installed, the error is GitHub's, which says how to install gh
 * @param {import("./sources.js").SiteReading[]} sites GitHub's reading first
 */
function errorOf(sites) {
  const errors = sites.filter((site) => site.error && !site.missing).map((site) => site.error);
  if (sites.every((site) => site.missing)) errors.push(sites[0].error);
  return errors.length ? errors.join(ERROR_SEPARATOR) : null;
}

/**
 * Skips the read while another copy is reading. Without `force`, also skips it when the list is fresh or Herdr's window
 * is hidden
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
      gitlabLogin: gitlab.login ?? previous?.gitlabLogin ?? null, pulls, error });
    noteReady(pulls, settings.readyGlowSeconds);
  } finally {
    setShared(Key.FETCHING, 0);
  }
}
