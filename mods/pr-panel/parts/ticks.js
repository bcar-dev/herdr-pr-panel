import { Selection } from "../lib/selection.js";

/** The cards ticked to be copied together, and the card under the pointer, which the keys act on */
export class Ticks {
  /** @private */
  selection = new Selection();
  /** @private @type {string | null} */
  pointed = null;
  /** @private @type {Pull[]} */
  pulls = [];
  /** @private @type {string[]} */
  visible = [];

  /**
   * Call at each render of the list. A card gone from the list is unticked, and one in a folded section stays ticked
   * @param {Pull[]} pulls in the list's order, folded sections included
   * @param {string[]} visible the urls of the cards drawn
   */
  show(pulls, visible) {
    this.pulls = pulls;
    this.visible = visible;
    this.selection.keepOnly(new Set(pulls.map((pull) => pull.url)));
    if (!visible.includes(this.pointed)) this.pointed = null;
  }

  count() { return this.selection.count(); }

  /** @param {string} url */
  has(url) { return this.selection.has(url); }

  /** @param {string} url */
  isPointed(url) { return this.pointed === url; }

  /**
   * @param {string} url
   * @param {boolean} hovered
   * @param {Context} context
   */
  point(url, hovered, context) {
    if (hovered === this.isPointed(url)) return;
    this.pointed = hovered ? url : null;
    context.notify();
  }

  /**
   * @param {string} url
   * @param {boolean} extend ticks every card from the last one clicked to this one
   * @param {Context} context
   */
  tick(url, extend, context) {
    this.selection.click(url, extend, this.visible);
    context.notify();
  }

  /**
   * Tells whether a card was under the pointer
   * @param {boolean} extend
   * @param {Context} context
   */
  tickPointed(extend, context) {
    if (!this.pointed) return false;
    this.tick(this.pointed, extend, context);
    return true;
  }

  /**
   * Tells whether any card was ticked
   * @param {Context} context
   */
  clear(context) {
    if (!this.count()) return false;
    this.selection.clear();
    context.notify();
    return true;
  }

  /** In the list's order */
  ticked() {
    return this.pulls.filter((pull) => this.has(pull.url));
  }

  /** What the copy shortcut takes: the ticked cards, else the one under the pointer */
  targets() {
    return this.count() ? this.ticked() : this.pulls.filter((pull) => this.isPointed(pull.url));
  }

  /**
   * What a card's menu acts on: the ticked cards when it is one of several, else itself
   * @param {Pull} pull
   */
  among(pull) {
    return this.count() > 1 && this.has(pull.url) ? this.ticked() : [pull];
  }
}
