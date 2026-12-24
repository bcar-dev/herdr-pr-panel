/**
 * The ids in `order` between `from` and `to`, both included, whichever comes first. Only `to` when either is missing
 * @param {string[]} order
 * @param {string} from
 * @param {string} to
 */
function span(order, from, to) {
  const fromAt = order.indexOf(from);
  const toAt = order.indexOf(to);
  return fromAt < 0 || toAt < 0 ? [to] : order.slice(Math.min(fromAt, toAt), Math.max(fromAt, toAt) + 1);
}

export class Selection {
  /** @private @type {Set<string>} */
  ids = new Set();
  /** @private @type {string | null} */
  anchor = null;

  count() { return this.ids.size; }

  /** @param {string} id */
  has(id) { return this.ids.has(id); }

  /**
   * Ticks or unticks. With `extend`, it ticks the range from the last box clicked instead. A range needs a tick to
   * start from, so while nothing is ticked the last box clicked is ignored
   * @param {string} id
   * @param {boolean} extend
   * @param {string[]} order the ids as the list shows them, across its sections
   */
  click(id, extend, order) {
    if (extend && this.anchor && this.ids.size > 0) {
      for (const other of span(order, this.anchor, id)) this.ids.add(other);
    } else if (!this.ids.delete(id)) {
      this.ids.add(id);
    }
    this.anchor = id;
  }

  clear() { this.ids.clear(); }

  /** @param {{ has(id: string): boolean }} listed */
  keepOnly(listed) {
    for (const id of this.ids) {
      if (!listed.has(id)) this.ids.delete(id);
    }
  }
}
