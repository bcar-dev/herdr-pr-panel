/** How long a Merge button stays armed, waiting for the click that confirms the merge */
export const ARMED_MS = 4_000;

/**
 * The Merge button that a first click armed. A second click on it within ARMED_MS merges. Waiting, Esc, or the pointer
 * leaving the button disarms it. One button at a time is armed
 */
export class Arming {
  /**
   * The armed button's pull request. A new arming is a new object, so the timer of an earlier one leaves it alone
   * @type {{ url: string } | null}
   */
  armed = null;

  /** @param {string} url */
  isArmed(url) {
    return this.armed?.url === url;
  }

  /**
   * A click on a Merge button. The first arms it, and a second on the armed button runs the merge
   * @param {string} url the pull request's
   * @param {() => Promise<void>} merge
   * @param {Context} context
   */
  press(url, merge, context) {
    if (this.isArmed(url)) {
      this.armed = null;
      context.spawn(async () => { await merge(); });
    } else {
      const arming = { url };
      this.armed = arming;
      context.timer.after(ARMED_MS, (later) => {
        if (this.armed === arming) this.disarm(later);
      });
    }
    context.notify();
  }

  /**
   * Disarms the armed button. Tells whether one was armed
   * @param {Context} context
   */
  disarm(context) {
    if (!this.armed) return false;
    this.armed = null;
    context.notify();
    return true;
  }
}
