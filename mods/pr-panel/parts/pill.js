import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import * as actions from "../actions.js";
import { Icon, Size, Space, Text } from "../config.js";
import { fill } from "../lib/format.js";
import { ElementId } from "./ids.js";
import { glyph } from "./look.js";

const PillWords = Object.freeze({
  SELECTED: "{count} selected", COPY_ONE: "Copy link", COPY_MANY: "Copy links", CLEAR: "Clear selection",
});
const Look = Object.freeze({ STRIP: 58, HEIGHT: 42, TOP: 8, START: 16, END: 7, SLIDE_MS: 180 });

/**
 * The pill of the ticked cards, in a strip of its own under the list so no click on it reaches a card. The strip stays
 * with no height while nothing is ticked, so Herdr can animate it, and the pill rises as it grows
 * @param {Theme} theme
 * @param {import("./ticks.js").Ticks} ticks
 */
export function pill(theme, ticks) {
  const count = ticks.count();
  const strip = h_flex()
    .id(ElementId.PILL)
    .flex_none()
    .h(count ? Look.STRIP : 0)
    .overflow_hidden()
    .items_start()
    .justify_center()
    .transition("height", { duration: Look.SLIDE_MS, easing: "ease-out" });
  if (!count) return strip;
  return strip.child(h_flex()
    .h(Look.HEIGHT)
    .mt(Look.TOP)
    .pl(Look.START)
    .pr(Look.END)
    .gap(Space.L)
    .items_center()
    .rounded_full()
    .bg(theme.popover)
    .border_1()
    .border_color(theme.border)
    .shadow_md()
    .text_size(Text.BODY)
    .child(div().flex_none().child(fill(PillWords.SELECTED, { count: String(count) })))
    .child(h_flex()
      .id(ElementId.PILL_COPY)
      .role("button")
      .h(Size.CONTROL)
      .flex_none()
      .px(Space.L)
      .gap(Space.S)
      .items_center()
      .rounded_full()
      .cursor_pointer()
      .bg(theme.raised)
      .border_1()
      .border_color(theme.border)
      .hover((style) => style.bg(theme.hover))
      .on_click((_event, context) => actions.copyLinks(ticks.ticked(), context))
      .child(glyph(Icon.COPY_DIFFS, Size.ICON, theme.foreground))
      .child(count > 1 ? PillWords.COPY_MANY : PillWords.COPY_ONE))
    .child(h_flex()
      .id(ElementId.PILL_CLEAR)
      .role("button")
      .accessibility_label(PillWords.CLEAR)
      .size(Size.CONTROL)
      .flex_none()
      .items_center()
      .justify_center()
      .rounded_full()
      .cursor_pointer()
      .hover((style) => style.bg(theme.hover))
      .on_click((_event, context) => { ticks.clear(context); })
      .child(glyph(Icon.CLOSE, Size.ICON, theme.muted))));
}
