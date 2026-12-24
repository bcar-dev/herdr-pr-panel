import { settings } from "herdr";
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import * as actions from "../actions.js";
import { Icon, Radius, Size, Space, Text } from "../config.js";
import { fill } from "../lib/format.js";
import { Keys } from "../lib/keys.js";
import { siteName } from "../lib/links.js";
import { Shortcut } from "./header.js";
import { overlay } from "./hints.js";
import { ElementId } from "./ids.js";
import { glyph } from "./look.js";
import { pressed, shortcutCaps } from "./shortcuts.js";
import { keycap } from "./tooltip.js";

const CopyWords = Object.freeze({ ONE: "Copy link", MANY: "Copy {count} links" });
const MenuWords = Object.freeze({
  SELECT: "Select",
  DESELECT: "Deselect",
  OPEN: "Open on {site}",
  CLEAR: "Clear selection",
});
const ANCHOR = "top_left";
const Look = Object.freeze({ WIDTH: 228, ROW: 31 });

/**
 * @typedef {{ icon: string, label: string, caps?: string[], shortcut?: KeyShortcut,
 *   run: (context: Context) => void }} Entry
 */

/** The menu a right-click on a card opens, at the pointer */
export class Menu {
  /** @type {{ url: string, pulls: Pull[], x: number, y: number } | null} `x` and `y` are inside the card */
  opened = null;
  /** @private */
  drawn = false;

  /** @param {import("./ticks.js").Ticks} ticks */
  constructor(ticks) {
    /** @private */
    this.ticks = ticks;
  }

  /** Call at the start of a render */
  begin() { this.drawn = false; }

  /** Call at the end of a render. A menu whose card is no longer drawn, folded or gone, closes */
  end() {
    if (!this.drawn) this.opened = null;
  }

  /**
   * Herdr gives the pointer's place in window pixels and scales every length by the zoom, so the zoom comes off first
   * @param {Pull} pull
   * @param {any} event the press on its card
   * @param {Context} context
   */
  open(pull, event, context) {
    const { x, y } = event.local_position ?? { x: 0, y: 0 };
    const zoom = Number(settings().zoom) || 1;
    this.opened = { url: pull.url, pulls: this.ticks.among(pull), x: x / zoom, y: y / zoom };
    context.notify();
  }

  /** @param {Context} context */
  close(context) {
    this.opened = null;
    context.notify();
  }

  /**
   * The keys of the menu's entries act on what the menu shows, whatever else is ticked. Tells whether it took the key
   * @param {any} event
   * @param {Context} context
   */
  key(event, context) {
    if (pressed(event, Keys.ESCAPE)) {
      this.close(context);
      return true;
    }
    const entry = this.entries().find(({ shortcut }) => shortcut && pressed(event, shortcut));
    if (entry) this.choose(entry, context);
    return Boolean(entry);
  }

  /**
   * @param {Entry} entry
   * @param {Context} context
   * @private
   */
  choose(entry, context) {
    this.close(context);
    entry.run(context);
  }

  /**
   * @return {Entry[]}
   * @private
   */
  entries() {
    const { ticks } = this;
    const { pulls } = this.opened;
    const [pull] = pulls;
    const several = pulls.length > 1;
    /** @type {Entry} */
    const copy = {
      icon: Icon.COPY_DIFFS,
      label: several ? fill(CopyWords.MANY, { count: String(pulls.length) }) : CopyWords.ONE,
      caps: shortcutCaps(Keys.COPY),
      shortcut: Keys.COPY,
      run: (context) => actions.copyLinks(pulls, context),
    };
    if (several) {
      return [copy, { icon: Icon.CLOSE, label: MenuWords.CLEAR, caps: [Shortcut.BACK],
        run: (context) => { ticks.clear(context); } }];
    }
    return [
      copy,
      { icon: Icon.CHECK, label: ticks.has(pull.url) ? MenuWords.DESELECT : MenuWords.SELECT,
        caps: shortcutCaps(Keys.TICK), shortcut: Keys.TICK, run: (context) => ticks.tick(pull.url, false, context) },
      { icon: Icon.EXTERNAL_LINK, label: fill(MenuWords.OPEN, { site: siteName(pull) }),
        run: () => actions.openPage(pull.url) },
    ];
  }

  /**
   * The popup hangs from an empty box at the pointer's place in the card, which must be `relative`
   * @param {Theme} theme
   * @param {Pull} pull the card's
   * @param {string} key the card's
   * @return {NativeElement[]}
   */
  anchor(theme, pull, key) {
    if (this.opened?.url !== pull.url) return [];
    this.drawn = true;
    const { x, y } = this.opened;
    return [div()
      .absolute()
      .left(x)
      .top(y)
      .size(0)
      .child(overlay(fill(ElementId.MENU_ANCHOR, { key }), ANCHOR, this.view(theme, key)))];
  }

  /**
   * Its presses and moves stay in it, so they reach neither the card under it nor that card's tooltips
   * @param {Theme} theme
   * @param {string} key
   * @private
   */
  view(theme, key) {
    const stay = (/** @type {unknown} */ _event, /** @type {Context} */ context) => context.stop_propagation();
    return v_flex()
      .id(fill(ElementId.MENU, { key }))
      .role("menu")
      .w(Look.WIDTH)
      .p(Space.XS)
      .rounded(Radius.CARD)
      .border_1()
      .border_color(theme.border)
      .bg(theme.popover)
      .shadow_lg()
      .text_size(Text.BODY)
      .text_color(theme.foreground)
      .on_mouse_down("left", stay)
      .on_mouse_down("right", stay)
      .on_mouse_move(stay)
      .on_mouse_down_out((/** @type {unknown} */ _event, /** @type {Context} */ context) => this.close(context))
      .children(this.entries().map((entry, nth) =>
        this.row(theme, entry, fill(ElementId.MENU_ROW, { key, nth: String(nth) }))));
  }

  /**
   * @param {Theme} theme
   * @param {Entry} entry
   * @param {string} id
   * @private
   */
  row(theme, entry, id) {
    return h_flex()
      .id(id)
      .role("menu_item")
      .h(Look.ROW)
      .flex_none()
      .px(Space.M)
      .gap(Space.M)
      .items_center()
      .rounded(Radius.ROW)
      .cursor_pointer()
      .hover((style) => style.bg(theme.hover))
      .on_click((/** @type {unknown} */ _event, /** @type {Context} */ context) => this.choose(entry, context))
      .child(glyph(entry.icon, Size.ICON, theme.muted))
      .child(div().flex_1().min_w_0().truncate().child(entry.label))
      .children((entry.caps ?? []).map((cap) => keycap(theme, cap)));
  }
}
