import { div, svg } from "gpui-kit";
import { Halo, Icon, Palette, Size, icon } from "../config.js";
import { paint } from "./look.js";

/** The opacity of the icon's colored parts while the panel is hidden. The button brightens when the panel shows */
const DIM = 0.7;

/**
 * Discs that breathe around the icon after a pull request turns ready to merge
 * @param {number} size the icon's size
 */
function halo(size) {
  const inset = (size - Halo.CORE) / 2;
  return div()
    .absolute()
    .inset_0()
    .loop("opacity", Halo.PULSE)
    .children(Halo.COLORS.map((color, nth) => div()
      .absolute()
      .top(inset - (nth + 1))
      .left(inset - (nth + 1))
      .size(Halo.CORE + 2 * (nth + 1))
      .rounded_full()
      .bg(`${color}${Halo.ALPHA}`)));
}

/**
 * One layer of the icon, over the others
 * @param {string} name one of Icon
 */
function layer(name) {
  return svg(icon(name)).absolute().top(0).left(0).size(Size.BAR_ICON);
}

/**
 * The pull request icon, with its left branch blue and its right branch green. The icon is two layers of one Lucide
 * icon, so each layer keeps its color. Like the rest of the button, it brightens while the panel shows. It is 19.2 px,
 * since a Lucide icon draws in 20 of its 24 units, so it shows 16 px like the other top-bar icons
 * @param {Theme} theme
 * @param {{ shown: boolean, glowing: boolean }} state
 */
export function logo(theme, { shown, glowing }) {
  const opacity = shown ? 1 : DIM;
  return div()
    .relative()
    .size(Size.BAR_ICON)
    .flex_none()
    .when(glowing, (element) => element.child(halo(Size.BAR_ICON)))
    .child(layer(Icon.PR_BASE).text_color(paint(theme, Palette.THREADS)).opacity(opacity))
    .child(layer(Icon.PR_BRANCH).text_color(paint(theme, Palette.READY)).opacity(opacity));
}
