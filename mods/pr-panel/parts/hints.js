import { div } from "gpui-kit";
import { Popup } from "gpui-base";
import { fill } from "../lib/format.js";
import { ElementId } from "./ids.js";
import { tooltip } from "./tooltip.js";

export const TOOLTIP_DELAY_MS = 1000;
export const BAR_TOOLTIP_DELAY_MS = 750;
const TOOLTIP_WARM_MS = 500;
const LEFT = "left";
const ANCHOR = "top_center";

/**
 * @typedef {{ caps?: string[], rows?: { label: string, count: number }[],
 *   hover?: (hovered: boolean, context: Context) => void }} HintOptions `rows` is a list under the label
 */

export class Hints {
  /**
   * @param {{ onBar?: boolean }} [options] `onBar` is for a top-bar button's tooltips, on the background's color and
   *   after BAR_TOOLTIP_DELAY_MS
   */
  constructor({ onBar = false } = {}) {
    /** @private */
    this.onBar = onBar;
  }

  /** @type {string | null} */
  shown = null;
  /** @private @type {{ id: string } | null} */
  waiting = null;
  /** @private */
  noDelayUntil = 0;
  /** @private @type {string | null} */
  hovered = null;
  /** @private @type {string | null} */
  pressed = null;
  /** @private @type {Set<string>} */
  drawn = new Set();

  /** Call at the start of a render */
  begin() { this.drawn = new Set(); }

  /**
   * Call at the end of a render. A control removed while the pointer was on it gets no leave event, so its tooltip is
   * removed here
   */
  end() {
    if (this.shown && !this.drawn.has(this.shown)) this.shown = null;
    if (this.waiting && !this.drawn.has(this.waiting.id)) this.waiting = null;
  }

  /**
   * The tooltip hangs from an anchor laid over the control, since a popup wrapped around the control would take room in
   * the layout. The control needs an id. It takes one hover handler, which the tooltip uses, so pass the control's own
   * as `hover`. A control that stops its presses calls `press(context)` from its own press handler
   * @param {Theme} theme
   * @param {NativeElement} control
   * @param {string} id unique among the tooltips drawn
   * @param {string} label
   * @param {HintOptions} [options]
   */
  on(theme, control, id, label, { caps = [], rows = [], hover } = {}) {
    this.drawn.add(id);
    const hinted = control
      .on_mouse_down(LEFT, (_event, context) => this.pressControl(id, context))
      .on_mouse_move((_event, context) => this.moved(id, context))
      .on_hover((hovered, context) => {
        hover?.(hovered, context);
        if (hovered) this.hovered = id;
        else this.left(id, context);
      });
    const shown = this.shown === id && label !== "";
    const content = shown ? tooltip(theme, { label, caps, rows, onBar: this.onBar }) : null;
    return hinted.relative().child(overlay(fill(ElementId.HINT, { id }), ANCHOR, content));
  }

  /**
   * Hides the tooltip on a press, for a control whose own press handler stops the press before the tooltip's sees it
   * @param {Context} context
   */
  press(context) {
    if (this.hovered) this.pressControl(this.hovered, context);
  }

  /**
   * @param {string} id
   * @param {Context} context
   * @private
   */
  moved(id, context) {
    if (this.pressed === id || this.shown === id || this.waiting?.id === id) return;
    if (this.shown || Date.now() < this.noDelayUntil) {
      this.show(id, context);
      return;
    }
    const visit = { id };
    this.waiting = visit;
    context.timer.after(this.onBar ? BAR_TOOLTIP_DELAY_MS : TOOLTIP_DELAY_MS, (later) => {
      if (this.waiting === visit) this.show(id, later);
    });
  }

  /**
   * @param {string} id
   * @param {Context} context
   * @private
   */
  show(id, context) {
    this.waiting = null;
    this.shown = id;
    context.notify();
  }

  /**
   * @param {string} id
   * @param {Context} context
   * @private
   */
  left(id, context) {
    if (this.hovered === id) this.hovered = null;
    if (this.pressed === id) this.pressed = null;
    if (this.waiting?.id === id) this.waiting = null;
    if (this.shown !== id) return;
    this.shown = null;
    this.noDelayUntil = Date.now() + TOOLTIP_WARM_MS;
    context.notify();
  }

  /**
   * @param {string} id
   * @param {Context} context
   * @private
   */
  pressControl(id, context) {
    this.pressed = id;
    this.waiting = null;
    this.noDelayUntil = 0;
    if (this.shown) { this.shown = null; context.notify(); }
  }
}

/**
 * @param {string} id
 * @param {import("gpui-kit").Anchor} anchor the popup's corner on the control
 * @param {any} content
 */
export function overlay(id, anchor, content) {
  return Popup.new(id, div().size_full())
    .absolute()
    .top(0)
    .left(0)
    .size_full()
    .anchor(anchor)
    .when(Boolean(content), (element) => element.content(content));
}
