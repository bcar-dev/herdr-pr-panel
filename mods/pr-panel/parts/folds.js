import { Section } from "../lib/model.js";

const FOLDED_KEY = "pr-panel/folded";
/** @type {readonly string[]} */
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

export class Folds {
  /** @private @type {Record<string, boolean>} */
  folds = stored();

  /** @param {string} id */
  isFolded(id) {
    return this.folds[id] ?? FOLDED_AT_FIRST.includes(id);
  }

  /** @param {string} id */
  toggle(id) {
    this.folds = { ...this.folds, [id]: !this.isFolded(id) };
    try {
      localStorage.setItem(FOLDED_KEY, JSON.stringify(this.folds));
    } catch {}
  }
}
