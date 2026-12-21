import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { Icon, Size, Space, Text } from "../config.js";
import { fill } from "../lib/format.js";
import { judge, sections } from "../lib/gates.js";
import * as store from "../store.js";
import { Arming } from "./arming.js";
import { Cards } from "./cards.js";
import { placeholders, message } from "./empty.js";
import { Folds } from "./folds.js";
import { Header } from "./header.js";
import { Hints } from "./hints.js";
import { ElementId } from "./ids.js";
import { legendView } from "./legend-view.js";
import { CLEAR, glyph } from "./look.js";
import { Picker } from "./picker.js";
import { Reloading } from "./reload.js";

/** The keys the panel handles while it has the keyboard, without a modifier */
const Key = Object.freeze({ RELOAD: "r", LEGEND: "l", ESCAPE: "escape" });
const LEFT = "left";
/**
 * The radius of the layout sheet's outer corners, which are the side panel's right corners. A bare panel rounds its
 * edge to match, so the accent edge of focus follows the corner instead of being cut by it
 */
const SHEET_CORNER = 11;
/** What the list says when it has no card, and the tooltip of a section's heading */
const ListWords = Object.freeze({
  UNREADABLE: "Can't read your pull/merge requests",
  NONE: "No open pull/merge request assigned to you",
  NONE_DETAIL: "Assign yourself on one and it shows here, with what blocks it",
  SHOW: "Show {section}",
  HIDE: "Hide {section}",
});

/**
 * Whether a key came with a modifier. The panel leaves those keys to Herdr
 * @param {any} event
 */
function modified(event) {
  const { control, alt, platform, shift } = event.modifiers ?? {};
  return Boolean(control || alt || platform || shift);
}

/** The open pull and merge requests assigned to you, by section, or the legend of what their squares mean */
export class Panel {
  /** Whether the body shows the legend instead of the cards. The legend's button or the L key opens it */
  legendShown = false;
  /** @type {any} The panel's keyboard focus, taken on a click in it */
  focus;

  /**
   * @param {{ bare?: boolean }} panelProps `bare` draws the panel on the side panel's own background, with no edge
   *   until it has the keyboard
   * @param {Context} [context] the view's context, which makes the panel's keyboard focus
   */
  constructor(panelProps, context) {
    this.bare = Boolean(panelProps?.bare);
    this.focus = context?.focus_handle?.() ?? null;
    this.hints = new Hints();
    this.reloading = new Reloading();
    this.folds = new Folds();
    this.arming = new Arming();
    this.picker = new Picker();
    this.cards = new Cards(this.hints, this.arming, this.picker);
    this.header = new Header(this.hints, {
      reload: (context) => this.reloadNow(context),
      legend: (context) => this.showLegend(!this.legendShown, context),
    });
  }

  /**
   * A reload the user asked for, with the button's look while it runs
   * @param {Context} context
   */
  reloadNow(context) {
    this.reloading.start(() => store.refresh(true), () => Boolean(store.data()?.error), context);
  }

  /**
   * @param {boolean} shown
   * @param {Context} context
   */
  showLegend(shown, context) {
    this.legendShown = shown;
    context.notify();
  }

  /**
   * R reloads, L shows or hides the legend, Escape disarms a Merge button or hides the legend. While the reviewers'
   * picker is open, the keys are its field's and Escape closes it
   * @param {any} event
   * @param {Context} context
   */
  keyDown(event, context) {
    if (this.picker.opened) {
      if (event.key !== Key.ESCAPE) return;
      this.picker.close(context);
      context.stop_propagation();
      return;
    }
    if (modified(event)) return;
    if (event.key === Key.RELOAD) this.reloadNow(context);
    else if (event.key === Key.LEGEND) this.showLegend(!this.legendShown, context);
    else if (event.key !== Key.ESCAPE || !this.escape(context)) return;
    context.stop_propagation();
  }

  /**
   * Escape disarms an armed Merge button, else hides the legend. Tells whether it did either
   * @param {Context} context
   * @private
   */
  escape(context) {
    if (this.arming.disarm(context)) return true;
    if (!this.legendShown) return false;
    this.showLegend(false, context);
    return true;
  }

  /**
   * Draws the panel with a clear 1 px edge that turns accent while the panel has the keyboard. The R key reloads then
   * @param {Theme} theme
   */
  render(theme) {
    const now = Date.now();
    const current = store.data();
    this.hints.begin();
    this.picker.begin();
    const header = this.header.render(theme, current, { phase: this.reloading.phase, legendShown: this.legendShown });
    const body = this.legendShown ? legendView(theme, this.cards, now) : this.list(theme, current, now);
    this.hints.end();
    this.picker.end();
    return v_flex()
      .id(ElementId.PANEL)
      .when(Boolean(this.focus), (element) => element
        .track_focus(this.focus)
        .on_mouse_down(LEFT, () => this.focus.focus()))
      .on_key_down((/** @type {any} */ event, /** @type {Context} */ context) => this.keyDown(event, context))
      .size_full()
      .min_w_0()
      .overflow_hidden()
      .border_1()
      .border_color(this.bare ? CLEAR : theme.border)
      .when(this.bare, (element) => element.rounded_r(SHEET_CORNER))
      .when(Boolean(this.focus), (element) => element.focus((style) => style.border_color(theme.accent)))
      .text_size(Text.BODY)
      .text_color(theme.foreground)
      .when(!this.bare, (element) => element.bg(theme.background))
      .child(header)
      .child(body);
  }

  /**
   * The cards by section, their shapes while the first list loads, or why there is none
   * @param {Theme} theme
   * @param {StoreData | null} current
   * @param {number} now
   */
  list(theme, current, now) {
    const list = v_flex()
      .id(ElementId.LIST)
      .flex_1()
      .min_h(0)
      .overflow_y_scrollbar()
      .px(Space.M)
      .pb(Space.M);
    if (!current) return list.children(placeholders(theme));
    if (current.error && !current.pulls.length) {
      return list.child(message(theme, Icon.CIRCLE_DASHED, ListWords.UNREADABLE, current.error));
    }
    const judged = current.pulls.map((pull) => judge(pull, store.durations(), now));
    if (!judged.length) {
      return list.child(message(theme, Icon.GIT_PULL_REQUEST, ListWords.NONE, ListWords.NONE_DETAIL));
    }
    const work = store.work();
    return list.children(sections(judged).map((section, nth) => this.section(theme, section, nth, work, now)));
  }

  /**
   * A section, with its heading, which folds it, then its cards unless folded. A hairline separates it from the section
   * before, so a folded section still reads as its own
   * @param {Theme} theme
   * @param {{ id: string, label: string, items: Judged[] }} section
   * @param {number} nth
   * @param {Record<string, string>} work
   * @param {number} now
   */
  section(theme, section, nth, work, now) {
    const folded = this.folds.isFolded(section.id);
    return v_flex()
      .flex_none()
      .gap(Space.S)
      .when(nth > 0, (element) => element.mt(Space.S).pt(Space.XS).border_t(1).border_color(theme.border))
      .child(this.sectionHeading(theme, section, folded))
      .when(!folded, (element) => element
        .children(section.items.map((item) => this.cards.card(theme, item, work[item.pull.url] ?? null, now))));
  }

  /**
   * A section's heading. The whole row folds the section. Its tooltip hangs from the words, so it centers under them
   * @param {Theme} theme
   * @param {{ id: string, label: string, items: Judged[] }} section
   * @param {boolean} folded
   */
  sectionHeading(theme, section, folded) {
    const id = fill(ElementId.SECTION, { section: section.id });
    const words = h_flex()
      .id(fill(ElementId.SECTION_WORDS, { section: section.id }))
      .flex_none()
      .gap(Space.S)
      .items_center()
      .child(glyph(folded ? Icon.CARET_RIGHT : Icon.CARET_DOWN, Size.ICON, theme.dim))
      .child(section.label)
      .child(div().text_color(theme.dim).child(String(section.items.length)));
    return h_flex()
      .id(id)
      .h(Size.SECTION)
      .flex_none()
      .px(Space.XS)
      .items_center()
      .cursor_pointer()
      .text_size(Text.HEADING)
      .font_bold()
      .text_color(theme.muted)
      .hover((style) => style.text_color(theme.foreground))
      .on_mouse_down(LEFT, (_event, context) => {
        this.hints.press(context);
        context.stop_propagation();
      })
      .on_click((_event, context) => {
        this.folds.toggle(section.id);
        context.notify();
      })
      .child(this.hints.on(theme, words, id,
        fill(folded ? ListWords.SHOW : ListWords.HIDE, { section: section.label.toLowerCase() })));
  }
}
