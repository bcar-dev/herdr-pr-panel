import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { Radius, Size, Space, Text } from "../config.js";
import { fill } from "../lib/format.js";
import { ElementId } from "./ids.js";
import { cardColor, glyph } from "./look.js";

/** How the placeholder cards pulse while the first list loads */
const PULSE = Object.freeze({ from: 0.35, to: 0.8, period: 1400 });
const PLACEHOLDERS = 3;
const GATES = 4;
/** A placeholder's bars for the repository, the number and the title. The title bar is shorter on each next card */
const Bar = Object.freeze({ HEIGHT: 8, REPO: 54, NUMBER: 28, TITLE: 150, TITLE_STEP: 30 });
const MESSAGE_ICON = 20;

/**
 * @param {Theme} theme
 * @param {number} width
 */
function bar(theme, width) {
  return div().h(Bar.HEIGHT).w(width).rounded(Radius.GATE).bg(theme.border);
}

/**
 * A card's shape while the first list loads
 * @param {Theme} theme
 * @param {number} nth
 */
function placeholder(theme, nth) {
  return v_flex()
    .id(fill(ElementId.PLACEHOLDER, { nth: String(nth) }))
    .flex_none()
    .mt(nth === 0 ? Space.L : Space.S)
    .p(Space.M)
    .gap(Space.M)
    .rounded(Radius.CARD)
    .bg(cardColor(theme))
    .loop("opacity", PULSE)
    .child(h_flex().gap(Space.S).child(bar(theme, Bar.REPO)).child(bar(theme, Bar.NUMBER))
      .child(bar(theme, Bar.TITLE - nth * Bar.TITLE_STEP)))
    .child(h_flex().gap(Space.XS).children(Array.from({ length: GATES }, () => div().flex_1().h(Size.GATE)
      .rounded(Radius.GATE).border_1().border_color(theme.border))));
}

/**
 * The cards' shapes while the first list loads
 * @param {Theme} theme
 */
export function placeholders(theme) {
  return Array.from({ length: PLACEHOLDERS }, (_, nth) => placeholder(theme, nth));
}

/**
 * What the panel shows instead of cards, as an icon, a title and a line of detail
 * @param {Theme} theme
 * @param {string} name one of Icon
 * @param {string} title
 * @param {string} detail
 */
export function message(theme, name, title, detail) {
  return v_flex()
    .flex_none()
    .mt(Space.XL * 2)
    .px(Space.XL)
    .gap(Space.S)
    .items_center()
    .child(glyph(name, MESSAGE_ICON, theme.dim))
    .child(div().text_color(theme.foreground).child(title))
    .child(div().text_size(Text.SMALL).text_color(theme.muted).text_center().child(detail));
}
