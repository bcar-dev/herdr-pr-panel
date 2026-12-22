import { div } from "gpui-kit";
import { Icon, Palette, Size } from "../config.js";
import { themed } from "../lib/color.js";
import { ElementId } from "./ids.js";
import { glyph } from "./look.js";

/** A reload shows for at least this long, so a quick one is still seen */
export const RELOAD_MIN_MS = 600;
export const RESULT_MS = 700;

export const Phase = Object.freeze({ IDLE: "idle", BUSY: "busy", DONE: "done", FAILED: "failed" });

/** @type {Lookup<ThemedColor>} */
const RESULT_COLORS = Object.freeze({ [Phase.DONE]: Palette.READY, [Phase.FAILED]: Palette.BEHIND });
/** @type {Lookup<string>} */
const PHASE_ICONS = Object.freeze({ [Phase.DONE]: Icon.CHECK, [Phase.FAILED]: Icon.TRIANGLE_ALERT });
const HALO_ALPHAS = Object.freeze(["66", "40", "26", "14"]);
const BREATH = Object.freeze({ from: 0.15, to: 1, period: 1200 });
const BORDER = 1;
const RGB_LENGTH = "#rrggbb".length;

export class Reloading {
  /** @type {string} */
  phase = Phase.IDLE;
  /** @private */
  run = 0;

  /**
   * @param {() => Promise<unknown>} work
   * @param {() => boolean} failed whether the read failed, asked once the work ends
   * @param {Context} context
   */
  start(work, failed, context) {
    if (this.phase === Phase.BUSY) return;
    const run = ++this.run;
    const startedAt = Date.now();
    this.phase = Phase.BUSY;
    context.notify();
    context.spawn(async (/** @type {Context} */ later) => {
      const ok = await work().then(() => !failed(), () => false);
      const left = startedAt + RELOAD_MIN_MS - Date.now();
      const finish = (/** @type {Context} */ now) => this.finish(run, ok, now);
      if (left > 0) later.timer.after(left, finish);
      else finish(later);
    });
  }

  /**
   * @param {number} run
   * @param {boolean} ok
   * @param {Context} context
   * @private
   */
  finish(run, ok, context) {
    this.phase = ok ? Phase.DONE : Phase.FAILED;
    context.notify();
    context.timer.after(RESULT_MS, (after) => {
      if (this.run !== run) return;
      this.phase = Phase.IDLE;
      after.notify();
    });
  }
}

/**
 * @param {Theme} theme
 * @param {string} phase
 */
export function phaseColor(theme, phase) {
  if (phase === Phase.BUSY) return theme.accent;
  return themed(RESULT_COLORS[phase], theme.background);
}

/**
 * A child sits inside the button's border, so each ring reaches out past it
 * @param {Color} color
 */
function halo(color) {
  const solid = color.slice(0, RGB_LENGTH);
  return div()
    .id(ElementId.RELOAD_HALO)
    .absolute()
    .top(0)
    .left(0)
    .size_full()
    .loop("opacity", BREATH)
    .children(HALO_ALPHAS.map((alpha, nth) => div()
      .absolute()
      .top(-(nth + 1 + BORDER))
      .left(-(nth + 1 + BORDER))
      .size(Size.ICON_BUTTON + 2 * (nth + 1))
      .rounded_full()
      .border_1()
      .border_color(/** @type {Color} */ (`${solid}${alpha}`))));
}

/**
 * @param {Theme} theme
 * @param {string} phase
 * @param {boolean} hovered
 */
export function reloadButton(theme, phase, hovered) {
  const color = phaseColor(theme, phase);
  return div()
    .id(ElementId.RELOAD)
    .relative()
    .size(Size.ICON_BUTTON)
    .flex_none()
    .flex()
    .items_center()
    .justify_center()
    .rounded_full()
    .cursor_pointer()
    .border_1()
    .border_color(color ?? theme.border)
    .when(phase === Phase.BUSY, (element) => element.child(halo(color)))
    .child(glyph(PHASE_ICONS[phase] ?? Icon.REFRESH, Size.ICON,
      color ?? (hovered ? theme.foreground : theme.muted)));
}
