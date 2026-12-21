import { div } from "gpui-kit";
import { Input, InputState, h_flex, v_flex } from "gpui-base";
import { changeReviewer } from "../actions.js";
import { Icon, Radius, Size, Space, Text } from "../config.js";
import { fill } from "../lib/format.js";
import { readCandidates } from "../sources.js";
import { readSettings } from "../store.js";
import { overlay } from "./hints.js";
import { ElementId } from "./ids.js";
import { glyph } from "./look.js";

/** What the reviewers' picker says */
const PickerWords = Object.freeze({
  SEARCH: "Find or type a login",
  ASK: "Ask {login}",
  READING: "Reading who can review…",
  UNREADABLE: "Can't read who can review: type a login",
  NOBODY: "Nobody to suggest: type a login",
});
const InputEvent = Object.freeze({ CHANGE: "change", SUBMIT: "submit" });
const LEFT = "left";
const ANCHOR = "top_left";
const Look = Object.freeze({ WIDTH: 260, LIST_HEIGHT: 240, ROW: 26, SEARCH: 30 });
/**
 * shortcut: the field is drawn after the click that opens the picker, so the keyboard is asked for again once it is.
 * Drop the second ask if Herdr focuses a field on the first ask before it is drawn
 */
const FOCUS_AGAIN_MS = 30;
/**
 * A press outside the picker closes it before the click it starts lands. A click on the reviews square that opened it
 * within this long only closes it, so the square opens and closes the picker
 */
const REOPEN_MS = 400;

/**
 * @typedef {{ reviewer: Reviewer, add: boolean, typed?: boolean }} Row a reviewer to ask, or to take off when `add` is
 *   false. `typed` is the login typed in the field, which no suggestion matches
 * @typedef {{ pull: Pull, input: any, query: string, candidates: Reviewer[] | null, failed: boolean }} Opened
 */

/**
 * The reviewers' picker of one card, open under its reviews square. It lists the reviewers asked, whom a click takes
 * off, then whom the site suggests, whom a click asks, and the login typed in its field. A choice closes it
 */
export class Picker {
  /** @type {Opened | null} */
  opened = null;
  /** Whom each pull request's picker offered, by url, read once a session @private @type {Map<string, Reviewer[]>} */
  known = new Map();
  /** The picker an outside press closed last @private @type {{ url: string, at: number } | null} */
  dismissed = null;
  /** Whether the open picker was drawn in the current render @private */
  drawn = false;

  /** @param {string} url */
  isOpen(url) {
    return this.opened?.pull.url === url;
  }

  /** Call at the start of a render */
  begin() { this.drawn = false; }

  /** Call at the end of a render. A picker whose card is no longer drawn, folded or gone, closes */
  end() {
    if (this.opened && !this.drawn) this.release();
  }

  /**
   * Opens the picker under a pull request's reviews square, with the keyboard in its field, and reads whom to suggest
   * @param {Pull} pull
   * @param {Context} context
   */
  open(pull, context) {
    const { dismissed } = this;
    this.dismissed = null;
    if (dismissed?.url === pull.url && Date.now() - dismissed.at < REOPEN_MS) return;
    this.release();
    const input = InputState.new({ placeholder: PickerWords.SEARCH });
    /** @type {Opened} */
    const opened = { pull, input, query: "", candidates: this.known.get(pull.url) ?? null, failed: false };
    this.opened = opened;
    input.on(InputEvent.CHANGE, (/** @type {unknown} */ _event, /** @type {Context} */ changed) => {
      opened.query = input.value();
      changed.notify();
    });
    input.on(InputEvent.SUBMIT, (/** @type {unknown} */ _event, /** @type {Context} */ submitted) => {
      const first = this.rows(opened).find((row) => row.add);
      if (first) this.choose(first, submitted);
    });
    input.focus();
    context.timer.after(FOCUS_AGAIN_MS, () => { if (this.opened === opened) input.focus(); });
    if (!opened.candidates) this.readCandidates(opened, context);
    context.notify();
  }

  /**
   * @param {Opened} opened
   * @param {Context} context
   * @private
   */
  readCandidates(opened, context) {
    context.spawn(async (/** @type {Context} */ later) => {
      try {
        opened.candidates = await readCandidates(opened.pull, readSettings());
        this.known.set(opened.pull.url, opened.candidates);
      } catch {
        opened.candidates = [];
        opened.failed = true;
      }
      later.notify();
    });
  }

  /** @param {Context} context */
  close(context) {
    this.release();
    context.notify();
  }

  /** @private */
  release() {
    this.opened?.input.release();
    this.opened = null;
  }

  /**
   * Asks the row's reviewer for a review, or takes them off, and closes the picker
   * @param {Row} row
   * @param {Context} context
   * @private
   */
  choose(row, context) {
    const { pull } = this.opened;
    this.close(context);
    context.spawn(async () => { await changeReviewer(pull, row.reviewer, row.add); });
  }

  /**
   * The picker's rows for what the field holds: the reviewers asked, then whom the site suggests, both narrowed to the
   * names and logins that hold the text, then the text itself as a login when it is nobody's
   * @param {Opened} opened
   * @return {Row[]}
   */
  rows(opened) {
    const typed = opened.query.trim();
    const query = typed.toLowerCase();
    const asked = opened.pull.reviewers ?? [];
    const candidates = opened.candidates ?? [];
    const taken = new Set(asked.map((reviewer) => reviewer.id.toLowerCase()));
    const matches = (/** @type {Reviewer} */ reviewer) => reviewer.name.toLowerCase().includes(query)
      || reviewer.id.toLowerCase().includes(query);
    const known = [...asked, ...candidates].some((reviewer) => reviewer.id.toLowerCase() === query);
    return [
      ...asked.filter(matches).map((reviewer) => ({ reviewer, add: false })),
      ...candidates.filter((reviewer) => !taken.has(reviewer.id.toLowerCase()) && matches(reviewer))
        .map((reviewer) => ({ reviewer, add: true })),
      ...(typed && !known ? [{ reviewer: { name: typed, id: typed }, add: true, typed: true }] : []),
    ];
  }

  /**
   * The popup the picker hangs from, laid over the reviews square, out of the layout's flow like a tooltip's anchor
   * @param {Theme} theme
   * @param {Pull} pull the card's, as last read
   * @param {string} key the card's
   */
  anchor(theme, pull, key) {
    const opened = this.isOpen(pull.url) ? this.opened : null;
    if (opened) {
      opened.pull = pull;
      this.drawn = true;
    }
    return overlay(fill(ElementId.PICKER_ANCHOR, { key }), ANCHOR, opened && this.view(theme, opened, key));
  }

  /**
   * The picker's box: its field, then its rows. A press in it stays in it, so the panel does not take the keyboard
   * from the field, and a press outside closes it
   * @param {Theme} theme
   * @param {Opened} opened
   * @param {string} key
   * @private
   */
  view(theme, opened, key) {
    const rows = this.rows(opened);
    const note = this.note(opened, rows);
    return v_flex()
      .id(fill(ElementId.PICKER, { key }))
      .w(Look.WIDTH)
      .p(Space.XS)
      .rounded(Radius.CARD)
      .border_1()
      .border_color(theme.border)
      .bg(theme.popover)
      .shadow_lg()
      .text_size(Text.SMALL)
      .text_color(theme.foreground)
      .on_mouse_down(LEFT, (/** @type {unknown} */ _event, /** @type {Context} */ context) => {
        context.stop_propagation();
      })
      .on_mouse_down_out((/** @type {unknown} */ _event, /** @type {Context} */ context) => {
        this.dismissed = { url: opened.pull.url, at: Date.now() };
        this.close(context);
      })
      .child(h_flex()
        .h(Look.SEARCH)
        .px(Space.S)
        .items_center()
        .child(Input.new(opened.input).flex_1().h_full().text_size(Text.SMALL).text_color(theme.foreground)))
      .child(div().h(1).mx(Space.XS).mb(Space.XS).bg(theme.border))
      .child(v_flex()
        .id(fill(ElementId.PICKER_LIST, { key }))
        .max_h(Look.LIST_HEIGHT)
        .overflow_y_scroll()
        .children(rows.map((row, nth) => this.row(theme, row, fill(ElementId.PICKER_ROW, { key, nth: String(nth) }))))
        .when(Boolean(note), (element) => element.child(div()
          .px(Space.S)
          .py(Space.XS)
          .text_color(theme.dim)
          .child(note))));
  }

  /**
   * What the picker says under its rows while it reads whom to suggest, when it could not, or when it has nobody
   * @param {Opened} opened
   * @param {Row[]} rows
   * @private
   */
  note(opened, rows) {
    if (!opened.candidates) return PickerWords.READING;
    if (opened.failed) return PickerWords.UNREADABLE;
    return rows.length ? null : PickerWords.NOBODY;
  }

  /**
   * One row: a check for a reviewer asked, then the name and the login. A click asks them, or takes them off
   * @param {Theme} theme
   * @param {Row} row
   * @param {string} id
   * @private
   */
  row(theme, row, id) {
    const { reviewer } = row;
    const label = row.typed ? fill(PickerWords.ASK, { login: reviewer.id }) : reviewer.name;
    return h_flex()
      .id(id)
      .h(Look.ROW)
      .flex_none()
      .px(Space.S)
      .gap(Space.S)
      .items_center()
      .rounded(Radius.ROW)
      .cursor_pointer()
      .hover((style) => style.bg(theme.hover))
      .on_click((/** @type {unknown} */ _event, /** @type {Context} */ context) => this.choose(row, context))
      .child(div().size(Size.GATE_ICON).flex_none().when(!row.add, (element) => element
        .child(glyph(Icon.CHECK, Size.GATE_ICON, theme.accent))))
      .child(div().min_w_0().truncate().child(label))
      .when(!row.typed && reviewer.id !== reviewer.name, (element) => element
        .child(div().flex_none().text_color(theme.dim).child(reviewer.id)));
  }
}
