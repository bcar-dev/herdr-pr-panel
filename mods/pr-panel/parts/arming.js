export const ARMED_MS = 4_000;

export class Arming {
  /**
   * A new arming is a new object, so the timer of an earlier one leaves it alone
   * @type {{ url: string } | null}
   */
  armed = null;

  /** @param {string} url */
  isArmed(url) {
    return this.armed?.url === url;
  }

  /**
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
   * Tells whether a button was armed
   * @param {Context} context
   */
  disarm(context) {
    if (!this.armed) return false;
    this.armed = null;
    context.notify();
    return true;
  }
}
