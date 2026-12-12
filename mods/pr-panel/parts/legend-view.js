import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { Size, Space, Text } from "../config.js";
import { fill } from "../lib/format.js";
import { LEGEND, LEGEND_STATES, findLook, findState, legendCards } from "../lib/legend.js";
import { Shortcut } from "./header.js";
import { CardKey, ElementId, LegendSquare } from "./ids.js";
import { keycap } from "./tooltip.js";

const NAME_WIDTH = 92;
/** What the legend says around its rows */
const LegendWords = Object.freeze({
  NEVER_BLOCKS: "Never blocks",
  NO_GATE_BLOCKS: "When no gate blocks",
  INTRO: "What the squares mean: each at rest, then filled when it is the one that blocks the card, with what the "
    + "status says",
  PRESS: "Press",
  OR: "or",
  BACK: "to go back to your pull/merge requests",
});

/**
 * @param {Theme} theme
 * @param {string} label
 */
function heading(theme, label) {
  return h_flex()
    .h(Size.SECTION)
    .flex_none()
    .px(Space.XS)
    .items_center()
    .text_size(Text.HEADING)
    .font_bold()
    .text_color(theme.muted)
    .child(label);
}

/** A row of the legend, as tall as a card's squares */
function row() {
  return h_flex()
    .flex_none()
    .h(Size.GATE + Space.S)
    .gap(Space.XS)
    .items_center();
}

/**
 * A block of the legend, after a hairline unless it is the first
 * @param {Theme} theme
 * @param {boolean} first
 */
function block(theme, first) {
  return v_flex()
    .flex_none()
    .gap(Space.XXS)
    .when(!first, (element) => element.mt(Space.S).pt(Space.XS).border_t(1).border_color(theme.border));
}

/**
 * The keys that go back to the cards, drawn as in the tooltips
 * @param {Theme} theme
 */
function keysLine(theme) {
  return h_flex()
    .flex_none()
    .flex_wrap()
    .px(Space.XS)
    .pt(Space.S)
    .pb(Space.XS)
    .gap(Space.XS)
    .items_center()
    .text_size(Text.SMALL)
    .text_color(theme.muted)
    .child(LegendWords.PRESS)
    .child(keycap(theme, Shortcut.LEGEND))
    .child(LegendWords.OR)
    .child(keycap(theme, Shortcut.BACK))
    .child(LegendWords.BACK);
}

/**
 * Every look of a gate's square, at rest then blocking, with the status it gives the card, then the cards whose status
 * no gate gives. Each look is drawn from a sample card that has it, with the cards' own drawing and clicks that do
 * nothing
 * @param {Theme} theme
 * @param {import("./cards.js").Cards} cards
 * @param {number} now
 */
export function legendView(theme, cards, now) {
  const { judged, work } = legendCards(now);
  const gates = LEGEND.map((gate, nth) => block(theme, nth === 0)
    .child(heading(theme, gate.label))
    .children(gate.looks.map((look, at) => lookRow(theme, cards, { judged, work }, gate.kind, look, at))));
  const states = LEGEND_STATES.map((state) => findState(judged, state)).filter(Boolean)
    .map((item) => stateRow(cards, theme, /** @type {Judged} */ (item)));
  return v_flex()
    .id(ElementId.LEGEND)
    .flex_1()
    .min_h(0)
    .overflow_y_scrollbar()
    .px(Space.M)
    .pb(Space.M)
    .child(div().px(Space.XS).pt(Space.S).text_size(Text.SMALL).text_color(theme.muted).child(LegendWords.INTRO))
    .child(keysLine(theme))
    .children(gates)
    .child(block(theme, false).child(heading(theme, LegendWords.NO_GATE_BLOCKS)).children(states));
}

/**
 * One look of a gate, with its square at rest, its square filled when it blocks the card, its name, and the card's
 * status. Every look has a sample card, which the tests check
 * @param {Theme} theme
 * @param {import("./cards.js").Cards} cards
 * @param {{ judged: Judged[], work: Record<string, string> }} sample
 * @param {string} kind
 * @param {Look} look
 * @param {number} at
 */
function lookRow(theme, cards, sample, kind, look, at) {
  const { item, index } = /** @type {{ item: Judged, index: number }} */ (findLook(sample.judged, sample.work, kind,
    look));
  const key = fill(CardKey.LEGEND_LOOK, { kind, at: String(at) });
  const work = look.work ?? null;
  const blocks = item.lit === index;
  const drawing = (/** @type {string} */ square) => ({ work, key: fill(CardKey.LEGEND_SQUARE, { look: key, square }),
    interactive: false });
  return row()
    .child(cards.square(theme, { ...item, lit: -1 }, index, drawing(LegendSquare.REST)))
    .child(blocks ? cards.square(theme, item, index, drawing(LegendSquare.LIT)) : div().size(Size.GATE).flex_none())
    .child(div().w(NAME_WIDTH).flex_none().ml(Space.S).truncate().text_size(Text.SMALL)
      .text_color(theme.foreground).child(look.name))
    .child(blocks ? cards.status(theme, item, { work, key, interactive: false })
      : div().ml(Space.XS).text_size(Text.SMALL).text_color(theme.dim).child(LegendWords.NEVER_BLOCKS));
}

/**
 * A whole card's squares and status, for a state no gate gives
 * @param {import("./cards.js").Cards} cards
 * @param {Theme} theme
 * @param {Judged} item
 */
function stateRow(cards, theme, item) {
  /** @type {Drawing} */
  const drawing = { work: null, key: fill(CardKey.LEGEND_STATE, { state: item.state }), interactive: false };
  return row()
    .children(item.gates.map((_gate, index) => cards.square(theme, item, index, drawing)))
    .child(cards.status(theme, item, drawing));
}
