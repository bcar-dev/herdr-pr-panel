import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { props, run, settings } from "herdr";
import { DEFAULT_BUTTON_BLOCK, Icon, Palette, Radius, Size, Space, Text, icon } from "../config.js";
import * as dock from "../dock.js";
import { fill } from "../lib/format.js";
import { judge, summary } from "../lib/gates.js";
import * as store from "../store.js";
import { Hints } from "./hints.js";
import { ElementId } from "./ids.js";
import { logo } from "./logo.js";
import { paint } from "./look.js";

const LEFT = "left";
const RESIZE = "layout.resize";
/** The button's tooltip before the first read ends, and after a read fails */
const Tips = Object.freeze({
  READING: "Reading your pull/merge requests",
  FAILED: "Pull/Merge requests: {error}",
});

/**
 * @typedef {{ block?: string, width?: unknown }} ButtonProps `block` is the button's block id. `width` is the button's
 *   width, so the top bar's buttons can share one size
 */

/** @return {ButtonProps} */
function buttonProps() {
  return /** @type {ButtonProps} */ (props() ?? {});
}

/**
 * The count the button shows and its color. It counts the pull requests that need you, else those ready to merge
 * @param {Theme} theme
 * @param {ReturnType<typeof summary>} counts
 */
function badge(theme, counts) {
  if (counts.needs) return { count: counts.needs, color: paint(theme, Palette.NEEDS) };
  if (counts.ready) return { count: counts.ready, color: paint(theme, Palette.READY) };
  return { count: 0, color: theme.foreground };
}

/** The top-bar button that shows and hides the panel, with how many pull requests need you */
export class PanelButton {
  /** The width last asked of the button's block @private */
  blockWidth = 0;
  /** @private */
  hints = new Hints({ onBar: true });
  /** Whether the button was last drawn glowing @private */
  drawnGlow = false;

  constructor() {
    dock.register();
  }

  /**
   * Whether the glow started or ended since the button was drawn. The mod's timer then draws it again, since nothing
   * else redraws it
   * @param {number} now
   */
  glowChanged(now) {
    return (store.glowUntil() > now) !== this.drawnGlow;
  }

  /**
   * Sets the width of the button's block. A layout block keeps the width the layout gives it, so the button sets its
   * own and stays flush with its neighbors whatever its count
   * @param {number} width window pixels
   * @private
   */
  fitBlock(width) {
    const px = width / (Number(settings().zoom) || 1);
    if (px === this.blockWidth) return;
    this.blockWidth = px;
    run(RESIZE, { id: buttonProps().block ?? DEFAULT_BUTTON_BLOCK, px });
  }

  /** @param {Theme} theme */
  render(theme) {
    const shown = dock.isShown();
    const now = Date.now();
    const current = store.data();
    const counts = summary((current?.pulls ?? []).map((pull) => judge(pull, store.durations(), now)));
    const failed = Boolean(current?.error);
    this.drawnGlow = store.glowUntil() > now;
    const tip = failed ? fill(Tips.FAILED, { error: String(current?.error) }) : current ? counts.tip : Tips.READING;
    this.hints.begin();
    const button = this.hints.on(theme, this.button(theme, current, counts, shown), ElementId.BUTTON, tip,
      { rows: failed || !current ? [] : counts.rows });
    this.hints.end();
    return h_flex()
      .id(ElementId.BUTTON_BAR)
      .size_full()
      .items_end()
      .bg(theme.chrome)
      .child(h_flex()
        .h(Size.BAND)
        .items_center()
        .child(button));
  }

  /**
   * The button, with the icon and its count. A set width centers them, with no side padding. The bar around the button
   * drags the window, so the button stops its presses from reaching the bar
   * @param {Theme} theme
   * @param {StoreData | null} current
   * @param {ReturnType<typeof summary>} counts
   * @param {boolean} shown
   * @private
   */
  button(theme, current, counts, shown) {
    const width = Number(buttonProps().width);
    const { count, color } = badge(theme, counts);
    const unread = Boolean(current?.error) && !current?.pulls.length;
    return h_flex()
      .id(ElementId.BUTTON)
      .h(Size.CONTROL)
      .px(width > 0 ? 0 : Size.BAR_PADDING)
      .gap(Space.S)
      .flex_none()
      .items_center()
      .when(width > 0, (element) => element.w(width).justify_center())
      .rounded(Radius.CONTROL)
      .text_size(Text.BAR)
      .bg(shown ? theme.selected : theme.chrome)
      .text_color(shown ? theme.foreground : theme.muted)
      .hover((style) => style.bg(theme.hover))
      .on_mouse_down(LEFT, (_event, context) => {
        this.hints.press(context);
        context.stop_propagation();
      })
      .on_click(() => dock.toggle())
      .on_size_change((size) => this.fitBlock(size.width))
      .child(unread ? svg(icon(Icon.CIRCLE_DASHED)).size(Size.BAR_ICON).flex_none()
        : logo(theme, { shown, glowing: this.drawnGlow }))
      .when(count > 0, (element) => element.child(div()
        .font_semibold()
        .text_color(color)
        .child(String(count))));
  }
}
