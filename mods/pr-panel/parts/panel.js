import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import * as actions from "../actions.js";
import { Icon, Size, Space, Text } from "../config.js";
import { fill } from "../lib/format.js";
import { judge, sections } from "../lib/gates.js";
import { Keys } from "../lib/keys.js";
import * as store from "../store.js";
import { Arming } from "./arming.js";
import { Cards } from "./cards.js";
import { placeholders, message } from "./empty.js";
import { Folds } from "./folds.js";
import { Header } from "./header.js";
import { Hints } from "./hints.js";
import { ElementId } from "./ids.js";
import { Keyboard } from "./keyboard.js";
import { legendView } from "./legend-view.js";
import { CLEAR, glyph } from "./look.js";
import { Menu } from "./menu.js";
import { Picker } from "./picker.js";
import { pill } from "./pill.js";
import { Reloading } from "./reload.js";
import { pressed } from "./shortcuts.js";
import { Ticks } from "./ticks.js";

const LEFT = "left";
const RIGHT = "right";
/**
 * The radius of the layout sheet's outer corners, which are the side panel's right corners. A bare panel rounds its
 * edge to match, so the accent edge of focus follows the corner instead of being cut by it
 */
const SHEET_CORNER = 11;
const ListWords = Object.freeze({
  UNREADABLE: "Can't read your pull/merge requests",
  NONE: "No open pull/merge request assigned to you",
  NONE_DETAIL: "Assign yourself on one and it shows here, with what blocks it",
  SHOW: "Show {section}",
  HIDE: "Hide {section}",
});

export class Panel {
  legendShown = false;
  /** @type {any} The panel's keyboard focus, taken while the pointer rests on it or on a click in it */
  focus;

  /**
   * @param {{ bare?: boolean }} panelProps `bare` draws the panel on the side panel's own background, with no edge
   *   until it has the keyboard
   * @param {Context} context the view's context, which makes the panel's keyboard focus
   */
  constructor(panelProps, context) {
    this.bare = Boolean(panelProps.bare);
    this.focus = context.focus_handle();
    this.hints = new Hints();
    this.reloading = new Reloading();
    this.folds = new Folds();
    this.arming = new Arming();
    this.picker = new Picker();
    this.ticks = new Ticks();
    this.menu = new Menu(this.ticks);
    this.keyboard = new Keyboard(this.focus, () => Boolean(this.picker.opened || this.menu.opened));
    this.cards = new Cards(this.hints, this.arming, this.picker, this.ticks, this.menu);
    this.header = new Header(this.hints, {
      reload: (context) => this.reloadNow(context),
      legend: (context) => this.showLegend(!this.legendShown, context),
    });
  }

  /** @param {Context} context */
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
   * @param {any} event
   * @param {Context} context
   */
  keyDown(event, context) {
    if (this.picker.opened) {
      if (!pressed(event, Keys.ESCAPE)) return;
      this.picker.close(context);
      context.stop_propagation();
      return;
    }
    if (this.menu.opened ? this.menu.key(event, context) : this.shortcut(event, context)) context.stop_propagation();
  }

  /**
   * Tells whether it took the key
   * @param {any} event
   * @param {Context} context
   * @private
   */
  shortcut(event, context) {
    if (pressed(event, Keys.ESCAPE)) return this.escape(context);
    if (pressed(event, Keys.RELOAD)) this.reloadNow(context);
    else if (pressed(event, Keys.LEGEND)) this.showLegend(!this.legendShown, context);
    else if (this.legendShown) return false;
    else if (pressed(event, Keys.TICK)) return this.ticks.tickPointed(Boolean(event.modifiers?.shift), context);
    else if (pressed(event, Keys.COPY)) return this.copyTargets(context);
    else return false;
    return true;
  }

  /**
   * Tells whether there was a card to copy
   * @param {Context} context
   * @private
   */
  copyTargets(context) {
    const targets = this.ticks.targets();
    if (targets.length) actions.copyLinks(targets, context);
    return targets.length > 0;
  }

  /**
   * Undoes one thing at a time. Tells whether there was any
   * @param {Context} context
   * @private
   */
  escape(context) {
    if (this.arming.disarm(context)) return true;
    if (!this.legendShown) return this.ticks.clear(context);
    this.showLegend(false, context);
    return true;
  }

  /** @param {Theme} theme */
  render(theme) {
    const now = Date.now();
    const current = store.data();
    this.hints.begin();
    this.picker.begin();
    this.menu.begin();
    const header = this.header.render(theme, current, { phase: this.reloading.phase, legendShown: this.legendShown });
    const body = this.legendShown ? legendView(theme, this.cards, now) : this.list(theme, current, now);
    this.hints.end();
    this.picker.end();
    this.menu.end();
    return v_flex()
      .id(ElementId.PANEL)
      .track_focus(this.focus)
      .on_mouse_down(LEFT, () => this.focus.focus())
      .on_mouse_down(RIGHT, () => this.focus.focus())
      .on_hover((hovered, context) => this.keyboard.hover(hovered, context))
      .on_key_down((/** @type {any} */ event, /** @type {Context} */ context) => this.keyDown(event, context))
      .size_full()
      .min_w_0()
      .overflow_hidden()
      .border_1()
      .border_color(this.bare ? CLEAR : theme.border)
      .when(this.bare, (element) => element.rounded_r(SHEET_CORNER))
      .focus((style) => style.border_color(theme.accent))
      .text_size(Text.BODY)
      .text_color(theme.foreground)
      .when(!this.bare, (element) => element.bg(theme.background))
      .child(header)
      .child(body)
      .when(!this.legendShown, (element) => element.child(pill(theme, this.ticks)));
  }

  /**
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
    const judged = current.pulls.map((pull) => judge(pull, store.durations(), now));
    const shown = sections(judged);
    this.ticks.show(shown.flatMap((section) => section.items.map((item) => item.pull)), shown
      .filter((section) => !this.folds.isFolded(section.id))
      .flatMap((section) => section.items.map((item) => item.pull.url)));
    if (current.error && !judged.length) {
      return list.child(message(theme, Icon.CIRCLE_DASHED, ListWords.UNREADABLE, current.error));
    }
    if (!judged.length) {
      return list.child(message(theme, Icon.GIT_PULL_REQUEST, ListWords.NONE, ListWords.NONE_DETAIL));
    }
    const work = store.work();
    return list.children(shown.map((section, nth) => this.section(theme, section, nth, work, now)));
  }

  /**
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
