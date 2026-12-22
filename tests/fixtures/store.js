import { setShared } from "herdr";
import { NOW } from "./pulls.js";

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
 * @param {Pull[]} pulls
 * @param {Partial<StoreData>} [read]
 * @return {StoreData}
 */
export function storeRead(pulls, read = {}) {
  const data = { fetchedAt: NOW, login: "joe", gitlabLogin: "joe", pulls, error: null, ...read };
  setShared(StoreKey.DATA, data);
  return data;
}

/** @param {Record<string, unknown>} [props] */
export function layoutWith(props = {}) {
  return { id: "root", children: [{ id: "panel", children: [{ id: "pull-requests", content: { props } }] }] };
}
