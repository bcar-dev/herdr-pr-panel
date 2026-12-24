import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import * as actions from "../actions.js";
import { Icon, Radius, Size, Space, Text } from "../config.js";
import { withAlpha } from "../lib/color.js";
import { faceColor, faces, initials } from "../lib/faces.js";
import { age, fill } from "../lib/format.js";
import { status } from "../lib/gates.js";
import { reference, siteName } from "../lib/links.js";
import { Keys } from "../lib/keys.js";
import { Action, State, Tone, WORK_GATES } from "../lib/model.js";
import { CardKey, ElementId, MORE_FACES } from "./ids.js";
import {
  CardLift, Emphasis, FACE_INK, cardColor, gateColor, glyph, readyColor, workWords,
} from "./look.js";
import { shortcutCaps } from "./shortcuts.js";

const CardWords = Object.freeze({
  OPEN: "Open {key} on {site}",
  DRAFT: "Draft",
  SELECT: "Select it to copy several links, with Shift for a range",
  CLICK_TO_OPEN: "Click to open it on {site}",
  READY_TIP: "Every gate passes\n{open}",
  STATUS_TIP: "{status}\n{open}",
});

const MergeWords = Object.freeze({
  MERGE: "Merge",
  ARMED: "Merge into {base}?",
  TIP: "Every gate passes\nClick to merge into {base}, then click again to confirm",
  ARMED_TIP: "Click again to merge into {base}\nEsc, waiting or moving away cancels",
});

const RIGHT = "right";
/** The box's mark is smaller than the box, which passes the card's text by `OVERHANG` so the two end together */
const Tick = Object.freeze({ MARK: 14, CHECK: 10, OVERHANG: 3 });

/** @param {Judged} item */
function mergeable(item) {
  return item.state === State.READY && item.pull.canMerge && item.pull.headSha !== null;
}

/** @type {Lookup<(pull: Pull) => Promise<void>>} */
const GATE_WORK = Object.freeze({
  [Action.REBASE]: actions.rebase,
  [Action.FIX]: actions.fixConflicts,
  [Action.PIPELINE]: actions.fixPipeline,
});

export class Cards {
  /**
   * @param {import("./hints.js").Hints} hints
   * @param {import("./arming.js").Arming} [arming] the armed Merge button. The legend's cards have none
   * @param {import("./picker.js").Picker} [picker] the reviewers' picker. The legend's cards have none
   * @param {import("./ticks.js").Ticks} [ticks] the cards ticked. The legend's cards have none
   * @param {import("./menu.js").Menu} [menu] the right-click's menu. The legend's cards have none
   */
  constructor(hints, arming, picker, ticks, menu) {
    /** @private */
    this.hints = hints;
    /** @private */
    this.arming = arming;
    /** @private */
    this.picker = picker;
    /** @private */
    this.ticks = ticks;
    /** @private */
    this.menu = menu;
  }

  /**
   * @param {Theme} theme
   * @param {Judged} item
   * @param {string | null} work one of Work, under way on it
   * @param {number} now
   */
  card(theme, item, work, now) {
    const { pull } = item;
    const key = fill(CardKey.PULL, { repo: pull.nameWithOwner, reference: reference(pull) });
    const edge = item.state === State.READY ? withAlpha(readyColor(theme), Emphasis.READY_EDGE) : cardColor(theme);
    return v_flex()
      .id(fill(ElementId.CARD, { key }))
      .flex_none()
      .px(Space.M)
      .pt(Space.S + 1)
      .pb(Space.M)
      .gap(Space.S)
      .rounded(Radius.CARD)
      .border_1()
      .border_color(edge)
      .bg(cardColor(theme))
      .hover((style) => style.bg(cardColor(theme, CardLift.HOVER)))
      .child(h_flex()
        .gap(Space.S)
        .items_center()
        .child(this.hints.on(theme, this.titleLine(theme, pull, key), fill(ElementId.OPEN, { key }),
          fill(CardWords.OPEN, { key, site: siteName(pull) })))
        .child(this.ageOrTick(theme, pull, key, now)))
      .child(this.gateRow(theme, item, work, key, true))
      .when(Boolean(this.ticks), (element) => element
        .on_hover((hovered, context) => this.ticks.point(pull.url, hovered, context)))
      .when(Boolean(this.menu), (element) => element
        .relative()
        .on_mouse_down(RIGHT, (event, context) => {
          this.hints.press(context);
          this.menu.open(pull, event, context);
        })
        .children(this.menu.anchor(theme, pull, key)));
  }

  /**
   * @param {Theme} theme
   * @param {Pull} pull
   * @param {string} key
   * @private
   */
  titleLine(theme, pull, key) {
    return h_flex()
      .id(fill(ElementId.OPEN, { key }))
      .flex_1()
      .min_w_0()
      .h(Size.GATE)
      .gap(Space.S)
      .items_center()
      .cursor_pointer()
      .on_click(() => actions.openPage(pull.url))
      .child(div().flex_none().text_size(Text.SMALL).text_color(theme.muted).child(pull.repo))
      .child(div().flex_none().text_size(Text.SMALL).text_color(theme.dim).child(reference(pull)))
      .child(div()
        .flex_1()
        .min_w_0()
        .truncate()
        .text_color(pull.draft ? theme.muted : theme.foreground)
        .child(pull.title))
      .when(pull.draft, (element) => element.child(div()
        .flex_none()
        .px(Space.XS)
        .rounded(Radius.GATE)
        .border_1()
        .border_color(theme.border)
        .text_size(Text.CAPTION)
        .text_color(theme.muted)
        .child(CardWords.DRAFT)));
  }

  /**
   * The age keeps its room under the tick box, so the title does not move when the box takes its place
   * @param {Theme} theme
   * @param {Pull} pull
   * @param {string} key
   * @param {number} now
   * @private
   */
  ageOrTick(theme, pull, key, now) {
    const ticked = Boolean(this.ticks?.has(pull.url));
    const shows = ticked || Boolean(this.ticks?.isPointed(pull.url));
    return h_flex()
      .relative()
      .flex_none()
      .h(Size.GATE)
      .min_w(Size.GATE)
      .items_center()
      .justify_end()
      .child(div()
        .text_size(Text.SMALL)
        .text_color(theme.dim)
        .when(shows, (element) => element.invisible())
        .child(age(pull.updatedAt, now)))
      .when(shows, (element) => element.child(div()
        .absolute()
        .top(0)
        .right(-Tick.OVERHANG)
        .child(this.tickBox(theme, pull, key, ticked))));
  }

  /**
   * @param {Theme} theme
   * @param {Pull} pull
   * @param {string} key
   * @param {boolean} ticked
   * @private
   */
  tickBox(theme, pull, key, ticked) {
    const id = fill(ElementId.TICK, { key });
    const box = h_flex()
      .id(id)
      .role("check_box")
      .checked(ticked)
      .size(Size.GATE)
      .items_center()
      .justify_center()
      .cursor_pointer()
      .on_click((/** @type {any} */ event, /** @type {Context} */ context) => this.ticks
        .tick(pull.url, Boolean(event.modifiers?.shift), context))
      .child(h_flex()
        .size(Tick.MARK)
        .items_center()
        .justify_center()
        .rounded(Radius.MARK)
        .border_1()
        .border_color(ticked ? theme.accent : theme.input)
        .bg(ticked ? theme.accent : theme.background)
        .when(ticked, (element) => element.child(glyph(Icon.CHECK, Tick.CHECK, theme.background))));
    return this.hints.on(theme, box, id, CardWords.SELECT, { caps: shortcutCaps(Keys.TICK) });
  }

  /**
   * @param {Theme} theme
   * @param {Judged} item
   * @param {string | null} work
   * @param {string} key
   * @param {boolean} interactive
   */
  gateRow(theme, item, work, key, interactive) {
    return h_flex()
      .gap(Space.XS)
      .items_center()
      .children(item.gates.map((gate, nth) => this.square(theme, item, nth, { work, key, interactive })))
      .child(this.status(theme, item, { work, key, interactive }));
  }

  /**
   * @param {Judged} item
   * @param {Gate} gate
   * @private
   */
  act(item, gate) {
    return (/** @type {unknown} */ _event, /** @type {Context} */ context) => {
      const start = GATE_WORK[gate.action];
      if (start) context.spawn(async () => { await start(item.pull); });
      else if (gate.action === Action.REVIEWERS) this.picker?.open(item.pull, context);
    };
  }

  /**
   * @param {Theme} theme
   * @param {Judged} item
   * @param {number} nth
   * @param {Drawing} drawing
   */
  square(theme, item, nth, { work, key, interactive }) {
    const gate = item.gates[nth];
    const lit = nth === item.lit;
    const color = gateColor(gate, theme);
    const working = Boolean(work) && gate.kind === WORK_GATES[work];
    const iconColor = working ? theme.accent : gate.tone === Tone.OK ? readyColor(theme) : (color ?? theme.dim);
    const mark = glyph(working || gate.tone === Tone.RUNNING ? Icon.PROGRESS : gate.icon, Size.GATE_ICON, iconColor);
    const action = working || !interactive ? null : gate.action;
    const id = fill(ElementId.GATE, { key, kind: gate.kind });
    const square = h_flex()
      .id(id)
      .size(Size.GATE)
      .flex_none()
      .items_center()
      .justify_center()
      .rounded(Radius.GATE)
      .border_1()
      .border_color(lit && color ? withAlpha(color, Emphasis.LIT_EDGE) : theme.border)
      .when(Boolean(lit && color), (element) => element.bg(withAlpha(color, Emphasis.LIT_FILL)))
      .when(Boolean(action), (element) => element
        .cursor_pointer()
        .hover((style) => style.border_color(color ?? theme.input))
        .on_click(this.act(item, gate)))
      .child(mark)
      .when(Boolean(this.picker) && interactive && gate.action === Action.REVIEWERS, (element) => element
        .child(this.picker.anchor(theme, item.pull, key)));
    const tip = working ? workWords(work, item.pull).tip : gate.tip;
    return this.hints.on(theme, square, id, tip);
  }

  /**
   * @param {Theme} theme
   * @param {Judged} item
   * @param {string | null} work
   * @param {boolean} interactive
   * @private
   */
  statusLook(theme, item, work, interactive) {
    const { pull } = item;
    const said = status(item);
    const gate = said.gate >= 0 ? item.gates[said.gate] : null;
    const open = fill(CardWords.CLICK_TO_OPEN, { site: siteName(pull) });
    if (work) return { ...workWords(work, pull), color: theme.accent, action: null, people: [] };
    const ready = item.state === State.READY;
    const action = !interactive ? null : gate ? (gate.action ? this.act(item, gate) : null)
      : () => actions.openPage(pull.url);
    return {
      text: said.text,
      color: gate ? gateColor(gate, theme) : ready ? readyColor(theme) : theme.muted,
      tip: gate ? gate.tip : fill(ready ? CardWords.READY_TIP : CardWords.STATUS_TIP, { status: said.text, open }),
      action,
      people: said.people ?? [],
    };
  }

  /**
   * @param {Theme} theme
   * @param {Judged} item
   * @param {Drawing} drawing
   */
  status(theme, item, { work, key, interactive }) {
    if (this.arming && interactive && !work && mergeable(item)) return this.mergeButton(theme, item, key, this.arming);
    const look = this.statusLook(theme, item, work, interactive);
    const id = fill(ElementId.STATUS, { key });
    const line = h_flex()
      .id(id)
      .min_w_0()
      .h(Size.GATE)
      .gap(Space.XS)
      .items_center()
      .text_size(Text.SMALL)
      .font_medium()
      .text_color(look.color)
      .when(Boolean(look.action), (element) => element
        .cursor_pointer()
        .on_click(look.action))
      .child(div().min_w_0().truncate().child(look.text))
      .when(look.people.length > 0, (element) => element.child(this.faces(theme, key, look.people)));
    return h_flex()
      .flex_1()
      .min_w_0()
      .ml(Space.XS)
      .child(this.hints.on(theme, line, id, look.tip));
  }

  /**
   * @param {Theme} theme
   * @param {Judged} item
   * @param {string} key
   * @param {import("./arming.js").Arming} arming
   * @private
   */
  mergeButton(theme, item, key, arming) {
    const { pull } = item;
    const armed = arming.isArmed(pull.url);
    const color = readyColor(theme);
    const ink = armed ? theme.background : color;
    const words = { base: pull.base };
    const id = fill(ElementId.MERGE, { key });
    const button = h_flex()
      .id(id)
      .min_w_0()
      .h(Size.GATE)
      .px(Space.S)
      .gap(Space.XS)
      .items_center()
      .rounded(Radius.GATE)
      .border_1()
      .border_color(withAlpha(color, Emphasis.LIT_EDGE))
      .bg(armed ? color : withAlpha(color, Emphasis.LIT_FILL))
      .text_size(Text.SMALL)
      .font_medium()
      .text_color(ink)
      .cursor_pointer()
      .hover((style) => style.border_color(color))
      .on_click((/** @type {unknown} */ _event, /** @type {Context} */ context) => arming
        .press(pull.url, () => actions.merge(pull), context))
      .child(glyph(Icon.GIT_MERGE, Size.GATE_ICON, ink))
      .child(div().min_w_0().truncate().child(armed ? fill(MergeWords.ARMED, words) : MergeWords.MERGE));
    const tip = fill(armed ? MergeWords.ARMED_TIP : MergeWords.TIP, words);
    const leave = (/** @type {boolean} */ hovered, /** @type {Context} */ context) => {
      if (!hovered && arming.isArmed(pull.url)) arming.disarm(context);
    };
    return h_flex()
      .flex_1()
      .min_w_0()
      .ml(Space.XS)
      .child(this.hints.on(theme, button, id, tip, { hover: leave }));
  }

  /**
   * @param {Theme} theme
   * @param {string} key the card's
   * @param {string[]} people
   * @private
   */
  faces(theme, key, people) {
    const { shown, more } = faces(people);
    const circles = shown.map((person, nth) => this.face(theme, fill(ElementId.FACE, { key, face: String(nth) }),
      { label: initials(person), fill: faceColor(person), ink: FACE_INK }, nth === 0));
    if (more.length) {
      circles.push(this.face(theme, fill(ElementId.FACE, { key, face: MORE_FACES }),
        { label: `+${more.length}`, fill: theme.selected, ink: theme.foreground }, !shown.length));
    }
    return h_flex().flex_none().ml(Space.XXS).items_center().children(circles);
  }

  /**
   * @param {Theme} theme
   * @param {string} id
   * @param {{ label: string, fill: Color, ink: Color }} look
   * @param {boolean} first
   * @private
   */
  face(theme, id, { label, fill, ink }, first) {
    return h_flex()
      .id(id)
      .size(Size.FACE)
      .flex_none()
      .rounded_full()
      .items_center()
      .justify_center()
      .bg(fill)
      .border_1()
      .border_color(cardColor(theme))
      .text_size(Text.FACE)
      .font_bold()
      .text_color(ink)
      .when(!first, (element) => element.ml(-Size.FACE_OVERLAP))
      .child(label);
  }
}
