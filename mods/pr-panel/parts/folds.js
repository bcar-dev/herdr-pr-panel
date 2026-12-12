import { Section } from "../lib/model.js";

/** Where the folded sections are kept, so they stay folded across restarts */
const FOLDED_KEY = "pr-panel/folded";
/**
 * The sections folded until the user opens them. Waiting for approval is a list of reviewers to chase now and then, so
 * it starts folded
 * @type {readonly string[]}
 */
const FOLDED_AT_FIRST = Object.freeze([Section.APPROVAL]);

/** @return {Record<string, boolean>} whether each section is folded, as last set, by section id */
function stored() {
  try {
    const folds = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? "{}");
    return folds && typeof folds === "object" && !Array.isArray(folds) ? folds : {};
  } catch {
    return {};
  }
}

/** Which sections show only their heading, kept across restarts */
export class Folds {
  /** @private @type {Record<string, boolean>} */
  folds = stored();

  /** @param {string} id */
  isFolded(id) {
    return this.folds[id] ?? FOLDED_AT_FIRST.includes(id);
  }

  /**
   * Folds a section, or opens it. When the folds cannot be stored, they are kept for this run only
   * @param {string} id
   */
  toggle(id) {
    this.folds = { ...this.folds, [id]: !this.isFolded(id) };
    try {
      localStorage.setItem(FOLDED_KEY, JSON.stringify(this.folds));
    } catch {
      return;
    }
  }
}
