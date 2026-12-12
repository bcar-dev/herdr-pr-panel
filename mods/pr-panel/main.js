import { View } from "gpui-kit";
import { checking, nextCommand, props, theme } from "herdr";
import * as dock from "./dock.js";
import { GLOW_TICK_MS, TICK_MS } from "./config.js";
import { PanelButton } from "./parts/button.js";
import { Panel } from "./parts/panel.js";
import * as store from "./store.js";

/** What a block of the mod draws, by its `part` prop. It draws the panel unless the prop names the button */
const Part = Object.freeze({ BUTTON: "button" });
/** The commands the mod runs, as `herdr-app do pr-panel.<command>` sends them */
const Command = Object.freeze({ TOGGLE: "toggle" });

/**
 * Reads the list now, then whenever it is due. Each tick also renews the marks of the work this copy has under way
 * @param {Context} context
 */
function keepFresh(context) {
  context.spawn(async () => { await store.refresh(); });
  context.timer.every(TICK_MS, (ticked) => {
    store.renewWork();
    ticked.spawn(async () => { await store.refresh(); });
  });
}

/**
 * Draws the button again when its glow starts or ends, since nothing else redraws it then
 * @param {PanelButton} button
 * @param {Context} context
 */
function watchGlow(button, context) {
  context.timer.every(GLOW_TICK_MS, (ticked) => {
    if (button.glowChanged(Date.now())) ticked.notify();
  });
}

/**
 * Runs the mod's commands. Each turn uses the context, where Herdr ends the loop once a newer build of the mod runs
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

/** The pull requests panel, or its top-bar button */
export default class PullRequests extends View {
  /** @type {PanelButton | Panel} */ part;

  /**
   * Draws the button or the panel. Under `herdr-app check`, which draws the mod once and ends, it starts no work that
   * would outlive the check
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
