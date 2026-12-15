import { setShared } from "herdr";
import { NOW } from "./pulls.js";

/** The keys of the store's shared state, as the store names them */
export const StoreKey = Object.freeze({
  DATA: "pr-panel/data",
  DURATIONS: "pr-panel/durations",
  TEAMS: "pr-panel/teams",
  WORK: "pr-panel/busy",
  FETCHING: "pr-panel/fetching",
  READY: "pr-panel/ready",
  GLOW_UNTIL: "pr-panel/glow-until",
});

/**
 * Stores a read, as the refresh would after reading these pull requests
 * @param {Pull[]} pulls
 * @param {Partial<StoreData>} [read]
 * @return {StoreData}
 */
export function storeRead(pulls, read = {}) {
  const data = { fetchedAt: NOW, login: "joe", gitlabLogin: "joe", pulls, error: null, ...read };
  setShared(StoreKey.DATA, data);
  return data;
}

/**
 * The layout with the panel's block, whose props hold the settings
 * @param {Record<string, unknown>} [props]
 */
export function layoutWith(props = {}) {
  return { id: "root", children: [{ id: "panel", children: [{ id: "pull-requests", content: { props } }] }] };
}
