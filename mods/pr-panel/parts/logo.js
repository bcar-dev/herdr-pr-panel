import { div, svg } from "gpui-kit";
import { Halo, Icon, Palette, Size, icon } from "../config.js";
import { paint } from "./look.js";

const DIM = 0.7;

function halo() {
  const inset = (Size.BAR_ICON - Halo.CORE) / 2;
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

/** @param {string} name one of Icon */
function layer(name) {
  return svg(icon(name)).absolute().top(0).left(0).size(Size.BAR_ICON);
}

/**
 * 19.2 px, since a Lucide icon draws in 20 of its 24 units, so it shows 16 px like the other top-bar icons. Two layers
 * of one icon, so each branch keeps its color
 * @param {Theme} theme
 * @param {{ shown: boolean, glowing: boolean }} state
 */
export function logo(theme, { shown, glowing }) {
  const opacity = shown ? 1 : DIM;
  return div()
    .relative()
    .size(Size.BAR_ICON)
    .flex_none()
    .when(glowing, (element) => element.child(halo()))
    .child(layer(Icon.PR_BASE).text_color(paint(theme, Palette.THREADS)).opacity(opacity))
    .child(layer(Icon.PR_BRANCH).text_color(paint(theme, Palette.READY)).opacity(opacity));
}
