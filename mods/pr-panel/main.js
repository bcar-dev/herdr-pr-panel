import { View } from "gpui-kit";
import { checking, nextCommand, props, theme } from "herdr";
import * as dock from "./dock.js";
import { GLOW_TICK_MS, TICK_MS } from "./config.js";
import { PanelButton } from "./parts/button.js";
import { Panel } from "./parts/panel.js";
import * as store from "./store.js";

const Part = Object.freeze({ BUTTON: "button" });
/** The commands the mod runs, as `herdr-app do pr-panel.<command>` sends them */
const Command = Object.freeze({ TOGGLE: "toggle" });

/** @param {Context} context */
function keepFresh(context) {
  context.spawn(async () => { await store.refresh(); });
  context.timer.every(TICK_MS, (ticked) => {
    store.renewWork();
    ticked.spawn(async () => { await store.refresh(); });
  });
}

/**
 * Nothing else redraws the button when its glow starts or ends
 * @param {PanelButton} button
 * @param {Context} context
 */
function watchGlow(button, context) {
  context.timer.every(GLOW_TICK_MS, (ticked) => {
    if (button.glowChanged(Date.now())) ticked.notify();
  });
}

/**
 * Herdr ends the loop at the use of its context once a newer build of the mod runs
 * @param {Context} context
 */
function answerCommands(context) {
  context.spawn(async (/** @type {Context} */ looping) => {
    for (;;) {
      if ((await nextCommand()) === Command.TOGGLE) dock.toggle();
      looping.notify();
    }
  });
}

export default class PullRequests extends View {
  /** @type {PanelButton | Panel} */ part;

  /**
   * `herdr-app check` draws the mod once and ends, so nothing may outlive the check
   * @param {unknown} _props
   * @param {Context} context
   */
  init(_props, context) {
    const partProps = /** @type {{ part?: string, bare?: boolean }} */ (props() ?? {});
    this.part = partProps.part === Part.BUTTON ? new PanelButton() : new Panel(partProps, context);
    if (checking()) return;
    keepFresh(context);
    if (!(this.part instanceof PanelButton)) return;
    watchGlow(this.part, context);
    answerCommands(context);
  }

  render() {
    return this.part.render(/** @type {Theme} */ (theme()));
  }
}
